import { createHash, randomBytes } from "node:crypto";
import { AGENT_HEADERS, agentRequestText, sha256Hex, signInText, verifyCasperText } from "@cascet/client";
import casperSdk from "casper-js-sdk";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { CloudConfig } from "./config.js";
import { CloudHttpError, sendError, type SessionInfo } from "./context.js";
import type { CloudDb } from "./db.js";
import type { Ledger } from "./ledger.js";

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
/** Open challenges in all: above this, sign-in answers 503 until old ones expire. */
export const MAX_OPEN_CHALLENGES_TOTAL = 10_000;
/** Agent nonces kept for replay checks; above this, agent requests answer 503. */
export const MAX_AGENT_NONCES = 50_000;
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
  /** `ip` is the client address (the per-key cap counts per key and IP). */
  challenge(publicKey: string, ip?: string): Challenge;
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
    challenge(publicKeyInput, ipInput) {
      const publicKey = normalizePublicKey(publicKeyInput);
      const ip = (ipInput ?? "unknown").slice(0, 64);
      const now = deps.now();
      const nowIso = now.toISOString();
      return db.tx(() => {
        sql.prepare("DELETE FROM auth_challenges WHERE expires_at <= ?").run(new Date(now.getTime() - CHALLENGE_TTL_MS).toISOString());
        const total = sql.prepare("SELECT COUNT(*) AS n FROM auth_challenges WHERE used_at IS NULL AND expires_at > ?").get(nowIso) as { n: number };
        if (Number(total.n) >= MAX_OPEN_CHALLENGES_TOTAL) throw new CloudHttpError(503, "busy", "too many open sign-in challenges right now; try again in a few minutes");
        const open = sql
          .prepare("SELECT COUNT(*) AS n FROM auth_challenges WHERE public_key = ? AND ip = ? AND used_at IS NULL AND expires_at > ?")
          .get(publicKey, ip, nowIso) as { n: number };
        if (Number(open.n) >= MAX_OPEN_CHALLENGES) throw new CloudHttpError(429, "too_many_challenges", "too many open sign-in challenges for this key; wait 5 minutes");
        const nonce = randomBytes(16).toString("hex");
        const expires = new Date(now.getTime() + CHALLENGE_TTL_MS).toISOString();
        sql
          .prepare("INSERT INTO auth_challenges(nonce, public_key, issued_at, expires_at, ip) VALUES (?,?,?,?,?)")
          .run(nonce, publicKey, nowIso, expires, ip);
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
        if (nonceCount >= MAX_AGENT_NONCES) {
          sendError(res, 503, "busy", "too many agent requests right now; try again in a minute");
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
        const stored = sql.prepare("INSERT INTO agent_nonces(nonce, expires_at) VALUES (?, ?) ON CONFLICT(nonce) DO NOTHING").run(nonce, nowMs + AGENT_NONCE_TTL_MS);
        if (Number(stored.changes) === 0) return refuse("this request nonce was already used");
        nonceCount++;
        req.agent = { publicKey, accountHash: accountHashOf(publicKey), team };
        next();
      };
    },
  };
  return auth;
}
