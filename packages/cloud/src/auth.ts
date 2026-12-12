import { createHash, randomBytes } from "node:crypto";
import { AGENT_HEADERS, agentRequestText, sha256Hex, signInText, verifyCasperText } from "@cascet/client";
import casperSdk from "casper-js-sdk";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { CloudConfig } from "./config.js";
import { CloudHttpError, sendError, type SessionInfo } from "./context.js";
import type { CloudDb } from "./db.js";
import type { Ledger } from "./ledger.js";
import { ipKey, networkKey } from "./rate-limit.js";

/**
 * Sign-in with a Casper key (design §4.2): a single-use text challenge, a
 * bearer token (only its sha256 is stored), admin checks, and agent-signed
 * requests (body hash, ±120 s, nonce replay cache).
 */

export const CHALLENGE_TTL_MS = 5 * 60_000;
export const SESSION_TTL_MS = 60 * 60_000;
export const ADMIN_SESSION_MAX_AGE_MS = 10 * 60_000;
/** Open challenges per (public key, client IP): a stranger cannot use up the owner's quota. */
export const MAX_OPEN_CHALLENGES = 5;
/**
 * Open challenges per network (IPv4 /24, IPv6 /48; networkKey): a new one pushes
 * out that network's oldest. The CLI signs within about a second, so a small
 * number is enough, and one network cannot fill the table for everybody.
 */
export const MAX_OPEN_CHALLENGES_PER_NETWORK = 16;
/**
 * Open challenges in all: a new one pushes out the oldest, so the table stays
 * bounded and sign-in never answers 503 because others asked for challenges.
 */
export const MAX_OPEN_CHALLENGES_TOTAL = 10_000;
/**
 * Used nonces kept per agent key: a new one pushes out that key's oldest, so one
 * key cannot fill the table for others. Only the key's own signed requests fill
 * its share. A request can be replayed only while its signed time is within
 * AGENT_SKEW_MS of the clock (at most 2 × AGENT_SKEW_MS after it was accepted);
 * an agent that keeps to the agent routes' 60 requests a minute needs 10 minutes
 * to send 600, so it only pushes out nonces whose replay window has closed.
 */
export const MAX_AGENT_NONCES_PER_KEY = 600;
/**
 * Used nonces kept in all (keys that only ask to join are not enrolled yet, so
 * the per-key cap alone does not bound the table): a new one pushes out the
 * oldest, so agent requests never answer 503 because the table is full.
 */
export const MAX_AGENT_NONCES_TOTAL = 100_000;
export const AGENT_NONCE_SWEEP_MS = 30_000;
export const AGENT_SKEW_MS = 120_000;
export const AGENT_NONCE_TTL_MS = 10 * 60_000;

const PUBLIC_KEY = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;
const NONCE_32 = /^[0-9a-f]{32}$/;

export interface Challenge {
  nonce: string;
  issued: string;
  expires: string;
  origin: string;
  network: string;
}

export interface Auth {
  /**
   * `clientAddress` is the client IP as the local proxy saw it: the per-key cap
   * counts per key and IP (IPv6 /64), the per-network cap per /24 or /48.
   */
  challenge(publicKey: string, clientAddress?: string): Challenge;
  verify(i: { publicKey: string; nonce: string; signature: string }): { token: string; expiresAt: string; accountId: string };
  session(token: string): SessionInfo | undefined;
  logout(token: string): void;
  requireSession(): RequestHandler;
  requireAdmin(): RequestHandler;
  /** Agent-signed requests; `enrolled: false` only for joining (the invite is the check there). */
  requireAgent(opts?: { enrolled?: boolean }): RequestHandler;
  /** Stop the nonce sweep. */
  close(): void;
}

export interface AuthDeps {
  config: Pick<CloudConfig, "publicOrigin" | "network" | "adminPublicKeys">;
  db: CloudDb;
  ledger: Ledger;
  now(): Date;
  /** Open-challenge caps (tests lower them). Default MAX_OPEN_CHALLENGES_PER_NETWORK and MAX_OPEN_CHALLENGES_TOTAL. */
  challengeCaps?: { perNetwork?: number; total?: number };
  /** Used agent nonce caps (tests lower them). Default MAX_AGENT_NONCES_PER_KEY and MAX_AGENT_NONCES_TOTAL. */
  agentNonceCaps?: { perKey?: number; total?: number };
}

export function normalizePublicKey(value: unknown): string {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!PUBLIC_KEY.test(key)) throw new CloudHttpError(400, "bad_public_key", 'publicKey must be a Casper public key ("01" + 64 hex or "02" + 66 hex)');
  try {
    casperSdk.PublicKey.fromHex(key);
  } catch {
    throw new CloudHttpError(400, "bad_public_key", "publicKey is not a valid Casper public key");
  }
  return key;
}

export function accountHashOf(publicKey: string): string {
  return `00${casperSdk.PublicKey.fromHex(publicKey).accountHash().toHex().toLowerCase()}`;
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function bearerOf(req: Request): string | undefined {
  const header = req.get("authorization");
  const match = header ? /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(header.trim()) : null;
  return match?.[1];
}

export function createAuth(deps: AuthDeps): Auth {
  const { db, ledger, config } = deps;
  const sql = db.sql;
  const caps = {
    perNetwork: Math.max(1, deps.challengeCaps?.perNetwork ?? MAX_OPEN_CHALLENGES_PER_NETWORK),
    total: Math.max(1, deps.challengeCaps?.total ?? MAX_OPEN_CHALLENGES_TOTAL),
  };
  const nonceCaps = {
    perKey: Math.max(1, deps.agentNonceCaps?.perKey ?? MAX_AGENT_NONCES_PER_KEY),
    total: Math.max(1, deps.agentNonceCaps?.total ?? MAX_AGENT_NONCES_TOTAL),
  };
  // Agent nonces live in SQLite, so a restart does not reopen the replay window.
  const sweepNonces = () => {
    try {
      sql.prepare("DELETE FROM agent_nonces WHERE expires_at <= ?").run(deps.now().getTime());
      nonceCount = Number((sql.prepare("SELECT COUNT(*) AS n FROM agent_nonces").get() as { n: number }).n);
    } catch {
      // the database is closed (shutting down)
    }
  };
  let nonceCount = 0;
  sweepNonces();
  /**
   * Record a used nonce (false: this key already used it). Then make room, oldest
   * first: within the key, then in all. Nonces stay single use until they expire
   * or are pushed out; nothing is ever refused because a cap was reached.
   */
  const storeNonce = (publicKey: string, nonce: string, nowMs: number): boolean =>
    db.tx(() => {
      const stored = sql
        .prepare("INSERT INTO agent_nonces(agent, nonce, expires_at) VALUES (?, ?, ?) ON CONFLICT(agent, nonce) DO NOTHING")
        .run(publicKey, nonce, nowMs + AGENT_NONCE_TTL_MS);
      if (Number(stored.changes) === 0) return false;
      nonceCount++;
      const trimmed = sql
        .prepare(
          "DELETE FROM agent_nonces WHERE rowid IN (SELECT rowid FROM agent_nonces WHERE agent = ? ORDER BY rowid DESC LIMIT -1 OFFSET ?)",
        )
        .run(publicKey, nonceCaps.perKey);
      nonceCount -= Number(trimmed.changes);
      // nonceCount is kept in step here and recounted by every sweep.
      if (nonceCount > nonceCaps.total) {
        const dropped = sql
          .prepare("DELETE FROM agent_nonces WHERE rowid IN (SELECT rowid FROM agent_nonces ORDER BY rowid LIMIT ?)")
          .run(nonceCount - nonceCaps.total);
        nonceCount -= Number(dropped.changes);
      }
      return true;
    });
  const sweepTimer = setInterval(sweepNonces, AGENT_NONCE_SWEEP_MS);
  sweepTimer.unref();

  function session(token: string): SessionInfo | undefined {
    const row = sql
      .prepare("SELECT account_id, public_key, created_at FROM sessions WHERE token_sha256 = ? AND revoked_at IS NULL AND expires_at > ?")
      .get(tokenHash(token), deps.now().toISOString()) as { account_id: string; public_key: string; created_at: string } | undefined;
    return row ? { accountId: row.account_id, publicKey: row.public_key, sessionCreatedAt: row.created_at } : undefined;
  }

  function sessionMiddleware(req: Request, res: Response): boolean {
    const token = bearerOf(req);
    const info = token ? session(token) : undefined;
    if (!info) {
      res.set("www-authenticate", 'Bearer realm="cascet-cloud"');
      sendError(res, 401, "unauthorized", "sign in first: cascet cloud login");
      return false;
    }
    req.cloud = info;
    return true;
  }

  const auth: Auth = {
    challenge(publicKeyInput, clientAddress) {
      const publicKey = normalizePublicKey(publicKeyInput);
      const address = clientAddress ?? "unknown";
      const ip = ipKey(address).slice(0, 64);
      const network = networkKey(address).slice(0, 64);
      const now = deps.now();
      const nowIso = now.toISOString();
      const count = (row: unknown) => Number((row as { n: number }).n);
      return db.tx(() => {
        sql.prepare("DELETE FROM auth_challenges WHERE expires_at <= ?").run(new Date(now.getTime() - CHALLENGE_TTL_MS).toISOString());
        const openForKey = sql
          .prepare("SELECT COUNT(*) AS n FROM auth_challenges WHERE public_key = ? AND ip = ? AND used_at IS NULL AND expires_at > ?")
          .get(publicKey, ip, nowIso);
        if (count(openForKey) >= MAX_OPEN_CHALLENGES) {
          throw new CloudHttpError(429, "too_many_challenges", "too many open sign-in challenges for this key; wait 5 minutes");
        }
        // Room for the new one, oldest first: within its network, then in all.
        const openInNetwork = sql.prepare("SELECT COUNT(*) AS n FROM auth_challenges WHERE net = ? AND used_at IS NULL AND expires_at > ?").get(network, nowIso);
        const networkExcess = count(openInNetwork) - caps.perNetwork + 1;
        if (networkExcess > 0) {
          sql
            .prepare(
              "DELETE FROM auth_challenges WHERE rowid IN (SELECT rowid FROM auth_challenges WHERE net = ? AND used_at IS NULL AND expires_at > ? ORDER BY rowid LIMIT ?)",
            )
            .run(network, nowIso, networkExcess);
        }
        const openInAll = sql.prepare("SELECT COUNT(*) AS n FROM auth_challenges WHERE used_at IS NULL AND expires_at > ?").get(nowIso);
        const totalExcess = count(openInAll) - caps.total + 1;
        if (totalExcess > 0) {
          sql
            .prepare("DELETE FROM auth_challenges WHERE rowid IN (SELECT rowid FROM auth_challenges WHERE used_at IS NULL AND expires_at > ? ORDER BY rowid LIMIT ?)")
            .run(nowIso, totalExcess);
        }
        const nonce = randomBytes(16).toString("hex");
        const expires = new Date(now.getTime() + CHALLENGE_TTL_MS).toISOString();
        sql
          .prepare("INSERT INTO auth_challenges(nonce, public_key, issued_at, expires_at, ip, net) VALUES (?,?,?,?,?,?)")
          .run(nonce, publicKey, nowIso, expires, ip, network);
        return { nonce, issued: nowIso, expires, origin: config.publicOrigin, network: config.network };
      });
    },

    verify({ publicKey: publicKeyInput, nonce, signature }) {
      const publicKey = normalizePublicKey(publicKeyInput);
      if (typeof nonce !== "string" || !NONCE_32.test(nonce)) throw new CloudHttpError(400, "bad_nonce", "nonce must be 32 hex characters");
      if (typeof signature !== "string" || !/^[0-9a-fA-F]{128,130}$/.test(signature)) {
        throw new CloudHttpError(400, "bad_signature", "signature must be 64 or 65 bytes of hex");
      }
      const now = deps.now();
      const nowIso = now.toISOString();
      const row = db.tx(() => {
        const found = sql.prepare("SELECT issued_at, expires_at FROM auth_challenges WHERE nonce = ? AND public_key = ?").get(nonce, publicKey) as
          | { issued_at: string; expires_at: string }
          | undefined;
        // Single use: mark it used before checking the signature.
        const changes = sql
          .prepare("UPDATE auth_challenges SET used_at = ? WHERE nonce = ? AND public_key = ? AND used_at IS NULL AND expires_at > ?")
          .run(nowIso, nonce, publicKey, nowIso);
        return Number(changes.changes) === 1 ? found : undefined;
      });
      if (!row) throw new CloudHttpError(401, "challenge_invalid", "this sign-in challenge is unknown, used or expired; ask for a new one");
      const text = signInText({
        origin: config.publicOrigin,
        network: config.network,
        publicKey,
        nonce,
        issued: row.issued_at,
        expires: row.expires_at,
      });
      if (!verifyCasperText(publicKey, text, signature)) throw new CloudHttpError(401, "bad_signature", "the signature does not match this key and challenge");
      const accountId = ledger.accountForKey(publicKey);
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
      sql
        .prepare("INSERT INTO sessions(token_sha256, account_id, public_key, created_at, expires_at) VALUES (?,?,?,?,?)")
        .run(tokenHash(token), accountId, publicKey, nowIso, expiresAt);
      return { token, expiresAt, accountId };
    },

    session,

    logout(token) {
      sql.prepare("UPDATE sessions SET revoked_at = ? WHERE token_sha256 = ? AND revoked_at IS NULL").run(deps.now().toISOString(), tokenHash(token));
    },

    requireSession() {
      return (req, res, next) => {
        if (sessionMiddleware(req, res)) next();
      };
    },

    requireAdmin() {
      return (req, res, next) => {
        if (!sessionMiddleware(req, res)) return;
        const info = req.cloud as SessionInfo;
        if (!config.adminPublicKeys.includes(info.publicKey)) {
          sendError(res, 403, "forbidden", "this key is not a CasCet Cloud admin");
          return;
        }
        if (deps.now().getTime() - Date.parse(info.sessionCreatedAt) > ADMIN_SESSION_MAX_AGE_MS) {
          sendError(res, 403, "stale_session", "admin actions need a session younger than 10 minutes: cascet cloud login again");
          return;
        }
        next();
      };
    },

    close() {
      clearInterval(sweepTimer);
    },

    requireAgent(agentOpts = {}) {
      const mustBeEnrolled = agentOpts.enrolled ?? true;
      return (req: Request, res: Response, next: NextFunction) => {
        const refuse = (message: string) => sendError(res, 401, "agent_unauthorized", message);
        const agentHeader = req.get(AGENT_HEADERS.agent) ?? "";
        const team = req.get(AGENT_HEADERS.team) ?? "";
        const time = req.get(AGENT_HEADERS.time) ?? "";
        const nonce = req.get(AGENT_HEADERS.nonce) ?? "";
        const signature = req.get(AGENT_HEADERS.signature) ?? "";
        let publicKey: string;
        try {
          publicKey = normalizePublicKey(agentHeader);
        } catch {
          refuse("missing or invalid agent key header");
          return;
        }
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(team)) return refuse("missing or invalid team header");
        if (!NONCE_32.test(nonce)) return refuse("missing or invalid nonce header");
        const timeMs = Date.parse(time);
        const nowMs = deps.now().getTime();
        if (!Number.isFinite(timeMs) || Math.abs(nowMs - timeMs) > AGENT_SKEW_MS) return refuse("request time is too far from the server's clock");
        // An unknown key costs one indexed SELECT, never a signature check or a stored nonce.
        if (mustBeEnrolled && !sql.prepare("SELECT 1 FROM team_agents WHERE team_id = ? AND public_key = ?").get(team, publicKey)) {
          sendError(res, 403, "not_enrolled", "this agent key is not enrolled in the team");
          return;
        }
        const text = agentRequestText({
          origin: config.publicOrigin,
          team,
          agent: publicKey,
          method: req.method.toUpperCase(),
          path: req.originalUrl,
          bodySha256: sha256Hex(req.rawBody ?? ""),
          time,
          nonce,
        });
        if (!verifyCasperText(publicKey, text, signature)) return refuse("the request signature does not match");
        if (!storeNonce(publicKey, nonce, nowMs)) return refuse("this request nonce was already used");
        req.agent = { publicKey, accountHash: accountHashOf(publicKey), team };
        next();
      };
    },
  };
  return auth;
}
