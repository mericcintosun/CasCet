import { createHash, randomBytes } from "node:crypto";
import { canonicalJson, grantText, policySha256, sha256Hex, teamPolicyText, verifyCasperText, type GrantV1, type TeamPolicyV1 } from "@cascet/client";
import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { normalizePublicKey } from "../auth.js";
import { CloudHttpError, sendError, type CloudContext, type CloudModule } from "../context.js";
import { byAccount, byAgent, byIp, limitOptions } from "../rate-limit.js";
import { ACCOUNT_HASH_RE, AMOUNT_RE, ASSET_RE, checkTeamPolicy, MAX_POLICY_DAYS, NETWORK_RE } from "./policy-check.js";

/**
 * Team control panel (plan 2, design §5 teams rows and §8). The server stores
 * admin-signed policies, invites, enrolled agent keys, approvals, approver-signed
 * grants and spend reports. It holds no key material: only public keys and
 * signatures. Bridges enforce the policy; the server is the mailbox.
 */

type Role = "admin" | "approver" | "viewer";
type Need = "member" | "approver" | "admin" | "owner";

interface TeamRow {
  id: string;
  account_id: string;
  name: string;
  frozen: number;
  created_at: string;
}
interface PolicyRow {
  team_id: string;
  version: number;
  policy_json: string;
  signer_key: string;
  signature: string;
  expires_at: string;
  created_at: string;
}
interface ApprovalRow {
  id: string;
  team_id: string;
  agent_key: string;
  request_json: string;
  request_sha256: string;
  status: "pending" | "granted" | "denied" | "expired";
  reason: string | null;
  created_at: string;
  expires_at: string;
}
interface GrantRow {
  id: string;
  approval_id: string;
  team_id: string;
  grant_json: string;
  signer_key: string;
  signature: string;
  max_uses: number;
  uses: number;
  valid_until: string;
  created_at: string;
}
interface ReportRow {
  team_id: string;
  agent_key: string;
  nonce: string;
  payer: string;
  pay_to: string;
  asset: string;
  network: string;
  amount_raw: string;
  valid_before: string | null;
  tool: string | null;
  gateway_origin: string | null;
  payment_id: string | null;
  tx_hash: string | null;
  created_at: string;
}

export const INVITE_TTL_MS = 24 * 60 * 60_000;
export const MAX_GRANT_USES = 10;
export const MAX_GRANT_MINUTES = 60;
export const MAX_REPORT_ITEMS = 50;
export const MAX_REPORT_ROWS = 5000;
/** Spend reports one agent may send in 24 h, and pending approvals it may hold. */
export const MAX_REPORTS_PER_DAY = 2000;
export const MAX_PENDING_APPROVALS = 10;
/** After a revocation, payments whose authorization ran out within this long may still be reported. */
export const REVOKED_REPORT_WINDOW_MS = 60 * 60_000;
/** Spend reports older than this are deleted (daily). */
export const REPORT_RETENTION_DAYS = 400;

/** validBefore of a report item (unix seconds, as a number or digits) in ms; undefined when absent or odd. */
function validBeforeMs(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d{1,13}$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n > 1e12 ? n : n * 1000;
}
const SIGNATURE_RE = /^[0-9a-f]{128,130}$/;
const TEAM_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PLAN_OK = new Set(["active", "pilot", "grace"]);
const RANK: Record<Role, number> = { viewer: 1, approver: 2, admin: 3 };

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const bad = (code: string, message: string) => new CloudHttpError(400, code, message);
const label = z
  .string()
  .max(80)
  .regex(/^[^\x00-\x1f\x7f]*$/, "no control characters");

/** "00" + 64 hex from "00<hex>", "account-hash-<hex>" or bare 64 hex (lower-cased). */
export function normalizeAccountHash(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim().toLowerCase();
  if (ACCOUNT_HASH_RE.test(v)) return v;
  if (/^account-hash-[0-9a-f]{64}$/.test(v)) return `00${v.slice(13)}`;
  if (/^[0-9a-f]{64}$/.test(v)) return `00${v}`;
  return undefined;
}

const approvalRequestSchema = z.strictObject({
  team: z.string().regex(TEAM_ID_RE),
  gateway: z
    .string()
    .max(500)
    .refine(v => {
      try {
        const u = new URL(v);
        return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password;
      } catch {
        return false;
      }
    }, "gateway must be an http(s) URL"),
  tool: z.string().regex(/^[\x21-\x7e]{1,128}$/, "tool must be 1-128 printable characters"),
  payTo: z.string().transform(v => v.toLowerCase()).pipe(z.string().regex(ACCOUNT_HASH_RE, 'payTo is "00" + 64 hex')),
  asset: z.string().transform(v => v.toLowerCase()).pipe(z.string().regex(ASSET_RE, "asset is a bare 64-hex contract hash")),
  network: z.string().regex(NETWORK_RE, "network is a Casper CAIP-2 id"),
  amountRaw: z.string().regex(AMOUNT_RE, "amountRaw is a whole number").refine(v => BigInt(v) > 0n, "amountRaw must be > 0"),
});

const grantSchema = z.strictObject({
  type: z.literal("cascet.grant"),
  v: z.literal(1),
  origin: z.string().max(200),
  team: z.string().regex(TEAM_ID_RE),
  grant: z.string().regex(/^G-[0-9a-f]{16,32}$/, 'grant id is "G-" + 16-32 hex'),
  approval: z.string().max(64),
  agent: z.string(),
  gateway: z.string().max(500),
  tool: z.string().max(128),
  payTo: z.string(),
  asset: z.string(),
  network: z.string(),
  maxAmountRaw: z.string().regex(AMOUNT_RE),
  uses: z.number().int().min(1).max(MAX_GRANT_USES),
  validUntil: z.string().max(40),
});

const reportItemSchema = z.strictObject({
  nonce: z.string().regex(/^(0x)?[0-9a-fA-F]{16,128}$/, "nonce is hex"),
  payer: z.string().max(80),
  payTo: z.string().max(80),
  asset: z.string().transform(v => v.toLowerCase()).pipe(z.string().regex(ASSET_RE)),
  network: z.string().regex(NETWORK_RE),
  amountRaw: z.string().regex(AMOUNT_RE),
  validBefore: z.union([z.string().max(40), z.number()]).optional(),
  tool: z.string().max(128).optional(),
  gateway: z.string().max(500).optional(),
  paymentId: z.string().max(100).optional(),
  txHash: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/)
    .optional(),
});

function zodReason(error: z.ZodError): string {
  const issue = error.issues[0];
  return `${issue?.path.length ? issue.path.join(".") : "body"}: ${issue?.message ?? "invalid"}`;
}

function parse<T extends z.ZodType>(schema: T, input: unknown, code: string): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw bad(code, zodReason(parsed.error));
  return parsed.data;
}

function bodyOf(req: Request): Record<string, unknown> {
  const body = req.body as unknown;
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

/** One CSV cell: quoted when needed; a leading formula character is neutralized. */
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const REPORT_CSV_HEADER = [
  "created_at",
  "day",
  "agent_key",
  "payer",
  "pay_to",
  "asset",
  "network",
  "amount_raw",
  "tool",
  "gateway",
  "nonce",
  "payment_id",
  "tx_hash",
  "valid_before",
];

export function createTeamsRouter(ctx: CloudContext): Router {
  const { db, config } = ctx;
  const sql = db.sql;
  const nowIso = () => ctx.now().toISOString();
  const r = Router();

  r.use(["/v1/teams", "/v1/agents"], rateLimit(limitOptions({ perMinute: 120, key: byIp })), (_req: Request, res: Response, next: NextFunction) => {
    if (!config.teams.enabled) return sendError(res, 404, "teams_disabled", "the team panel is not enabled on this server");
    next();
  });

  // ---------- helpers ----------

  const teamById = (id: string) => sql.prepare("SELECT * FROM teams WHERE id = ?").get(id) as TeamRow | undefined;
  const roleOf = (teamId: string, publicKey: string) =>
    (sql.prepare("SELECT role FROM team_members WHERE team_id = ? AND public_key = ?").get(teamId, publicKey) as { role: Role } | undefined)?.role;

  /** The team if the signed-in key may do `need` on it; 404 when it has no access at all (no probing). */
  function access(req: Request, need: Need): TeamRow {
    const info = req.cloud!;
    const id = String(req.params.id ?? "");
    const team = TEAM_ID_RE.test(id) ? teamById(id) : undefined;
    const owner = team?.account_id === info.accountId;
    const role = team ? roleOf(team.id, info.publicKey) : undefined;
    if (!team || (!owner && !role)) throw new CloudHttpError(404, "not_found", "no such team");
    if (owner) return team;
    const ok = need === "member" || (need === "approver" && RANK[role!] >= RANK.approver) || (need === "admin" && role === "admin");
    if (!ok) throw new CloudHttpError(403, "forbidden", need === "owner" ? "only the team's account can do this" : `this needs the team role ${need}`);
    return team;
  }

  const planState = (team: TeamRow) => ctx.ledger.entitlementState(team.account_id, "team", ctx.now()).state;
  function requirePlan(team: TeamRow): void {
    if (!PLAN_OK.has(planState(team))) throw new CloudHttpError(403, "plan_inactive", "team plan not active");
  }

  const latestPolicy = (teamId: string) =>
    sql.prepare("SELECT * FROM team_policies WHERE team_id = ? ORDER BY version DESC LIMIT 1").get(teamId) as PolicyRow | undefined;

  function expirePending(teamId: string): void {
    sql.prepare("UPDATE approvals SET status = 'expired' WHERE team_id = ? AND status = 'pending' AND expires_at <= ?").run(teamId, nowIso());
  }

  const grantFor = (approvalId: string) => sql.prepare("SELECT * FROM grants WHERE approval_id = ?").get(approvalId) as GrantRow | undefined;

  function approvalView(a: ApprovalRow) {
    const g = grantFor(a.id);
    return {
      id: a.id,
      team: a.team_id,
      agent: a.agent_key,
      status: a.status,
      reason: a.reason ?? undefined,
      request: JSON.parse(a.request_json) as unknown,
      createdAt: a.created_at,
      expiresAt: a.expires_at,
      ...(g
        ? {
            grant: JSON.parse(g.grant_json) as GrantV1,
            signature: g.signature,
            signerKey: g.signer_key,
            uses: g.uses,
            maxUses: g.max_uses,
          }
        : {}),
    };
  }

  /** The verified agent's team, checked against the team named in the query/body, with its enrollment. */
  function agentTeam(req: Request, named: unknown, opts: { active: boolean }) {
    const agent = req.agent!;
    if (named !== undefined && named !== agent.team) throw bad("team_mismatch", "the team does not match the signed team header");
    const team = teamById(agent.team);
    if (!team) throw new CloudHttpError(404, "not_found", "no such team");
    const row = sql.prepare("SELECT state, revoked_at FROM team_agents WHERE team_id = ? AND public_key = ?").get(team.id, agent.publicKey) as
      | { state: "active" | "revoked"; revoked_at: string | null }
      | undefined;
    if (!row) throw new CloudHttpError(403, "not_enrolled", "this agent key is not enrolled in the team");
    if (opts.active && row.state !== "active") throw new CloudHttpError(403, "agent_revoked", "this agent key was revoked by a team admin");
    sql.prepare("UPDATE team_agents SET last_seen_at = ? WHERE team_id = ? AND public_key = ?").run(nowIso(), team.id, agent.publicKey);
    return { team, state: row.state, revokedAt: row.state === "revoked" ? (row.revoked_at ?? nowIso()) : undefined };
  }

  const chain =
    (first: RequestHandler, second: RequestHandler): RequestHandler =>
    (req, res, next) =>
      first(req, res, err => (err ? next(err) : second(req, res, next)));
  const sessionAuth = ctx.auth.requireSession();
  const accountLimit = rateLimit(limitOptions({ perMinute: 60, key: byAccount }));
  /** Session, then a per-account limit (an attacker rotating IPs still has one account). */
  const session = chain(sessionAuth, accountLimit);
  const agentLimit = rateLimit(limitOptions({ perMinute: 60, key: byAgent }));
  const agentAuth = chain(ctx.auth.requireAgent(), agentLimit);
  const joinAuth = chain(ctx.auth.requireAgent({ enrolled: false }), agentLimit);

  // ---------- teams (bearer) ----------

  r.post("/v1/teams", session, (req, res) => {
    const info = req.cloud!;
    const name = parse(z.strictObject({ name: label.min(1) }), bodyOf(req), "bad_team").name.trim();
    if (!name) throw bad("bad_team", "name must not be empty");
    const state = ctx.ledger.entitlementState(info.accountId, "team", ctx.now()).state;
    if (!PLAN_OK.has(state)) throw new CloudHttpError(403, "plan_inactive", `a team needs an active team plan (now: ${state})`);
    const id = `team_${randomBytes(8).toString("hex")}`;
    const at = nowIso();
    db.tx(() => {
      // The team plan is priced per team.
      const owned = sql.prepare("SELECT COUNT(*) AS n FROM teams WHERE account_id = ?").get(info.accountId) as { n: number };
      if (Number(owned.n) >= config.teams.maxTeamsPerAccount) {
        throw new CloudHttpError(403, "plan_limit", `your team plan covers ${config.teams.maxTeamsPerAccount} team(s); each team needs its own plan`);
      }
      sql.prepare("INSERT INTO teams(id, account_id, name, frozen, created_at) VALUES (?,?,?,0,?)").run(id, info.accountId, name, at);
      sql.prepare("INSERT INTO team_members(team_id, public_key, role, added_at) VALUES (?,?,'admin',?)").run(id, info.publicKey, at);
    });
    ctx.audit(info.publicKey, "team.create", id, { name });
    res.status(201).json({ id, name, createdAt: at, admin: info.publicKey });
  });

  r.get("/v1/teams", session, (req, res) => {
    const info = req.cloud!;
    const rows = sql
      .prepare(
        `SELECT t.id, t.name, t.frozen, t.created_at, t.account_id, m.role FROM teams t
         LEFT JOIN team_members m ON m.team_id = t.id AND m.public_key = ?
         WHERE t.account_id = ? OR m.public_key IS NOT NULL ORDER BY t.created_at`,
      )
      .all(info.publicKey, info.accountId) as unknown as Array<TeamRow & { role: Role | null }>;
    res.json({
      teams: rows.map(t => ({ id: t.id, name: t.name, frozen: t.frozen === 1, createdAt: t.created_at, owner: t.account_id === info.accountId, role: t.role ?? undefined })),
    });
  });

  r.get("/v1/teams/:id", session, (req, res) => {
    const team = access(req, "member");
    const policy = latestPolicy(team.id);
    const ent = ctx.ledger.entitlementState(team.account_id, "team", ctx.now());
    res.json({
      id: team.id,
      name: team.name,
      frozen: team.frozen === 1,
      createdAt: team.created_at,
      owner: team.account_id === req.cloud!.accountId,
      role: roleOf(team.id, req.cloud!.publicKey),
      entitlement: { state: ent.state, endsAt: ent.endsAt },
      policyVersion: policy?.version ?? 0,
      policyExpiresAt: policy?.expires_at,
      members: sql.prepare("SELECT public_key AS publicKey, role, added_at AS addedAt FROM team_members WHERE team_id = ? ORDER BY added_at").all(team.id),
      agents: sql
        .prepare(
          "SELECT public_key AS publicKey, account_hash AS accountHash, label, state, joined_at AS joinedAt, last_seen_at AS lastSeenAt FROM team_agents WHERE team_id = ? ORDER BY joined_at",
        )
        .all(team.id),
    });
  });

  r.get("/v1/teams/:id/policy", session, (req, res) => {
    const team = access(req, "member");
    const p = latestPolicy(team.id);
    res.json(p ? { version: p.version, policy: JSON.parse(p.policy_json), signature: p.signature, signerKey: p.signer_key, createdAt: p.created_at } : { version: 0, policy: null });
  });

  r.post("/v1/teams/:id/members", session, (req, res) => {
    const team = access(req, "owner");
    const body = parse(z.strictObject({ publicKey: z.string(), role: z.enum(["admin", "approver", "viewer"]) }), bodyOf(req), "bad_member");
    const publicKey = normalizePublicKey(body.publicKey);
    const existing = roleOf(team.id, publicKey);
    // An admin keeps admin (it already includes approving); remove it first to lower its role.
    if (existing === "admin" && body.role !== "admin") {
      res.json({ publicKey, role: "admin", unchanged: true, note: "already an admin (admins can approve); remove the member first to lower its role" });
      return;
    }
    sql
      .prepare("INSERT INTO team_members(team_id, public_key, role, added_at) VALUES (?,?,?,?) ON CONFLICT(team_id, public_key) DO UPDATE SET role = excluded.role")
      .run(team.id, publicKey, body.role, nowIso());
    ctx.audit(req.cloud!.publicKey, "team.member.add", team.id, { publicKey, role: body.role });
    res.json({ publicKey, role: body.role });
  });

  r.delete("/v1/teams/:id/members/:key", session, (req, res) => {
    const team = access(req, "owner");
    const publicKey = normalizePublicKey(req.params.key);
    const out = sql.prepare("DELETE FROM team_members WHERE team_id = ? AND public_key = ?").run(team.id, publicKey);
    if (Number(out.changes) === 0) throw new CloudHttpError(404, "not_found", "no such member");
    ctx.audit(req.cloud!.publicKey, "team.member.remove", team.id, { publicKey });
    res.json({ removed: publicKey });
  });

  r.post("/v1/teams/:id/invites", session, (req, res) => {
    const team = access(req, "admin");
    requirePlan(team);
    const body = parse(z.strictObject({ label: label.optional() }), bodyOf(req), "bad_invite");
    const code = randomBytes(16).toString("base64url");
    const expiresAt = new Date(ctx.now().getTime() + INVITE_TTL_MS).toISOString();
    sql.prepare("INSERT INTO team_invites(code_sha256, team_id, label, expires_at) VALUES (?,?,?,?)").run(sha256(code), team.id, body.label ?? null, expiresAt);
    ctx.audit(req.cloud!.publicKey, "team.invite", team.id, { label: body.label });
    res.status(201).json({ team: team.id, code, expiresAt });
  });

  r.post("/v1/teams/:id/policies", session, (req, res) => {
    const team = access(req, "admin");
    requirePlan(team);
    const body = bodyOf(req);
    const checked = checkTeamPolicy(body.policy);
    if (!checked.ok) throw bad("bad_policy", checked.reason);
    const policy = body.policy as TeamPolicyV1;
    if (typeof body.signature !== "string" || !SIGNATURE_RE.test(body.signature.toLowerCase())) throw bad("bad_signature", "signature must be 64 or 65 bytes of hex");
    const signerKey = normalizePublicKey(body.signerKey);
    if (policy.team !== team.id) throw bad("wrong_team", `the policy names team ${policy.team}, not ${team.id}`);
    if (policy.origin !== config.publicOrigin) throw bad("wrong_origin", `the policy names origin ${policy.origin}, not ${config.publicOrigin}`);
    const nowMs = ctx.now().getTime();
    const expiresMs = Date.parse(policy.expiresAt);
    if (expiresMs <= nowMs) throw bad("policy_expired", "the policy has already expired");
    if (expiresMs - nowMs > MAX_POLICY_DAYS * 86_400_000) throw bad("policy_too_long", `a policy may run at most ${MAX_POLICY_DAYS} days from now`);
    if (Date.parse(policy.issuedAt) > nowMs + 5 * 60_000) throw bad("policy_future", "issuedAt is in the future (check the clock)");
    if (roleOf(team.id, signerKey) !== "admin") throw new CloudHttpError(403, "signer_not_admin", "the signer is not a member with role admin");
    if (!policy.admins.includes(signerKey)) throw new CloudHttpError(403, "signer_not_listed", "the signer is not listed in policy.admins");
    const text = teamPolicyText({ origin: config.publicOrigin, team: team.id, version: policy.version, expires: policy.expiresAt, policySha256: policySha256(policy) });
    if (!verifyCasperText(signerKey, text, body.signature)) throw new CloudHttpError(403, "bad_signature", "the policy signature does not match the signer key");
    db.tx(() => {
      const current = latestPolicy(team.id)?.version ?? 0;
      if (policy.version <= current) throw new CloudHttpError(409, "stale_version", `version must be greater than ${current}`);
      sql
        .prepare("INSERT INTO team_policies(team_id, version, policy_json, signer_key, signature, expires_at, created_at) VALUES (?,?,?,?,?,?,?)")
        .run(team.id, policy.version, canonicalJson(policy), signerKey, body.signature!.toString().toLowerCase(), policy.expiresAt, nowIso());
    });
    ctx.audit(req.cloud!.publicKey, "team.policy.publish", team.id, { version: policy.version, signerKey });
    res.status(201).json({ team: team.id, version: policy.version, expiresAt: policy.expiresAt });
  });

  r.post("/v1/teams/:id/agents/:key/revoke", session, (req, res) => {
    const team = access(req, "admin");
    const publicKey = normalizePublicKey(req.params.key);
    const out = sql
      .prepare("UPDATE team_agents SET state = 'revoked', revoked_at = COALESCE(revoked_at, ?) WHERE team_id = ? AND public_key = ?")
      .run(nowIso(), team.id, publicKey);
    if (Number(out.changes) === 0) throw new CloudHttpError(404, "not_found", "no such agent in this team");
    ctx.audit(req.cloud!.publicKey, "team.agent.revoke", team.id, { publicKey });
    res.json({ agent: publicKey, state: "revoked" });
  });

  r.post("/v1/teams/:id/freeze", session, (req, res) => {
    const team = access(req, "admin");
    const frozen = parse(z.strictObject({ frozen: z.boolean().optional() }), bodyOf(req), "bad_freeze").frozen ?? true;
    sql.prepare("UPDATE teams SET frozen = ? WHERE id = ?").run(frozen ? 1 : 0, team.id);
    ctx.audit(req.cloud!.publicKey, frozen ? "team.freeze" : "team.unfreeze", team.id);
    res.json({ team: team.id, frozen });
  });

  r.get("/v1/teams/:id/approvals", session, (req, res) => {
    const team = access(req, "member");
    expirePending(team.id);
    const status = typeof req.query.status === "string" ? req.query.status : "pending";
    if (!["pending", "granted", "denied", "expired", "all"].includes(status)) throw bad("bad_status", "status is pending, granted, denied, expired or all");
    const rows = (
      status === "all"
        ? sql.prepare("SELECT * FROM approvals WHERE team_id = ? ORDER BY created_at DESC LIMIT 200").all(team.id)
        : sql.prepare("SELECT * FROM approvals WHERE team_id = ? AND status = ? ORDER BY created_at DESC LIMIT 200").all(team.id, status)
    ) as unknown as ApprovalRow[];
    res.json({ approvals: rows.map(approvalView) });
  });

  const approvalOf = (teamId: string, aid: string) =>
    sql.prepare("SELECT * FROM approvals WHERE id = ? AND team_id = ?").get(aid, teamId) as ApprovalRow | undefined;

  r.get("/v1/teams/:id/approvals/:aid", session, (req, res) => {
    const team = access(req, "member");
    expirePending(team.id);
    const a = approvalOf(team.id, String(req.params.aid));
    if (!a) throw new CloudHttpError(404, "not_found", "no such approval");
    res.json(approvalView(a));
  });

  r.post("/v1/teams/:id/approvals/:aid/grant", session, (req, res) => {
    const team = access(req, "approver");
    requirePlan(team);
    expirePending(team.id);
    const a = approvalOf(team.id, String(req.params.aid));
    if (!a) throw new CloudHttpError(404, "not_found", "no such approval");
    if (a.status !== "pending") throw new CloudHttpError(409, "not_pending", `this approval is ${a.status}`);
    const body = bodyOf(req);
    const grant = parse(grantSchema, body.grant, "bad_grant") as GrantV1;
    if (typeof body.signature !== "string" || !SIGNATURE_RE.test(body.signature.toLowerCase())) throw bad("bad_signature", "signature must be 64 or 65 bytes of hex");
    const signerKey = normalizePublicKey(body.signerKey);
    const request = JSON.parse(a.request_json) as z.infer<typeof approvalRequestSchema>;
    const mismatch =
      grant.origin !== config.publicOrigin
        ? "origin"
        : grant.team !== team.id
          ? "team"
          : grant.approval !== a.id
            ? "approval"
            : grant.agent !== a.agent_key
              ? "agent"
              : grant.gateway !== request.gateway
                ? "gateway"
                : grant.tool !== request.tool
                  ? "tool"
                  : grant.payTo !== request.payTo
                    ? "payTo"
                    : grant.asset !== request.asset
                      ? "asset"
                      : grant.network !== request.network
                        ? "network"
                        : BigInt(grant.maxAmountRaw) < BigInt(request.amountRaw)
                          ? "maxAmountRaw"
                          : undefined;
    if (mismatch) throw bad("grant_mismatch", `the grant's ${mismatch} does not match the approval request`);
    const nowMs = ctx.now().getTime();
    const until = Date.parse(grant.validUntil);
    if (!Number.isFinite(until) || until <= nowMs) throw bad("grant_expired", "validUntil must be in the future");
    if (until - nowMs > MAX_GRANT_MINUTES * 60_000) throw bad("grant_too_long", `a grant is valid for at most ${MAX_GRANT_MINUTES} minutes`);
    if (signerKey === a.agent_key) throw new CloudHttpError(403, "self_approval", "an agent cannot approve its own request");
    const policy = latestPolicy(team.id);
    const approvers = policy ? (JSON.parse(policy.policy_json) as TeamPolicyV1).approvers : [];
    if (!approvers.includes(signerKey)) throw new CloudHttpError(403, "signer_not_approver", "the signer is not listed in the current policy's approvers");
    if (!verifyCasperText(signerKey, grantText(grant), body.signature)) throw new CloudHttpError(403, "bad_signature", "the grant signature does not match the signer key");
    db.tx(() => {
      const flipped = sql
        .prepare("UPDATE approvals SET status = 'granted' WHERE id = ? AND team_id = ? AND status = 'pending' AND expires_at > ?")
        .run(a.id, team.id, nowIso());
      if (Number(flipped.changes) !== 1) throw new CloudHttpError(409, "not_pending", "this approval is no longer pending");
      sql
        .prepare(
          "INSERT INTO grants(id, approval_id, team_id, grant_json, signer_key, signature, max_uses, uses, valid_until, created_at) VALUES (?,?,?,?,?,?,?,0,?,?)",
        )
        .run(grant.grant, a.id, team.id, JSON.stringify(grant), signerKey, String(body.signature).toLowerCase(), grant.uses, new Date(until).toISOString(), nowIso());
    });
    ctx.audit(req.cloud!.publicKey, "team.approval.grant", team.id, { approval: a.id, grant: grant.grant, signerKey, uses: grant.uses });
    res.status(201).json(approvalView(approvalOf(team.id, a.id)!));
  });

  r.post("/v1/teams/:id/approvals/:aid/deny", session, (req, res) => {
    const team = access(req, "approver");
    expirePending(team.id);
    const reason = parse(z.strictObject({ reason: z.string().max(200).optional() }), bodyOf(req), "bad_deny").reason;
    const out = sql
      .prepare("UPDATE approvals SET status = 'denied', reason = ? WHERE id = ? AND team_id = ? AND status = 'pending'")
      .run(reason ?? null, String(req.params.aid), team.id);
    if (Number(out.changes) !== 1) throw new CloudHttpError(409, "not_pending", "no pending approval with this id");
    ctx.audit(req.cloud!.publicKey, "team.approval.deny", team.id, { approval: req.params.aid });
    res.json(approvalView(approvalOf(team.id, String(req.params.aid))!));
  });

  r.get("/v1/teams/:id/reports", session, (req, res) => {
    const team = access(req, "member");
    const q = req.query;
    const nowMs = ctx.now().getTime();
    const from = typeof q.from === "string" && q.from ? Date.parse(q.from) : nowMs - 30 * 86_400_000;
    const to = typeof q.to === "string" && q.to ? Date.parse(q.to) : nowMs + 60_000;
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw bad("bad_range", "from and to must be ISO dates with from < to");
    const rows = sql
      .prepare("SELECT * FROM spend_reports WHERE team_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at, nonce LIMIT ?")
      .all(team.id, new Date(from).toISOString(), new Date(to).toISOString(), MAX_REPORT_ROWS) as unknown as ReportRow[];
    if (q.format === "csv") {
      const lines = [REPORT_CSV_HEADER.join(",")];
      for (const row of rows) {
        lines.push(
          [
            row.created_at,
            row.created_at.slice(0, 10),
            row.agent_key,
            row.payer,
            row.pay_to,
            row.asset,
            row.network,
            row.amount_raw,
            row.tool,
            row.gateway_origin,
            row.nonce,
            row.payment_id,
            row.tx_hash,
            row.valid_before,
          ]
            .map(csvCell)
            .join(","),
        );
      }
      res.type("text/csv; charset=utf-8").set("content-disposition", `attachment; filename="${team.id}-report.csv"`).send(`${lines.join("\r\n")}\r\n`);
      return;
    }
    const sums = new Map<string, { agent: string; day: string; payTo: string; asset: string; network: string; count: number; amountRaw: bigint }>();
    const perAsset = new Map<string, { asset: string; network: string; count: number; amountRaw: bigint }>();
    for (const row of rows) {
      const day = row.created_at.slice(0, 10);
      const key = [row.agent_key, day, row.pay_to, row.asset, row.network].join("|");
      const s = sums.get(key) ?? { agent: row.agent_key, day, payTo: row.pay_to, asset: row.asset, network: row.network, count: 0, amountRaw: 0n };
      s.count++;
      s.amountRaw += BigInt(row.amount_raw);
      sums.set(key, s);
      const ak = `${row.network}|${row.asset}`;
      const t = perAsset.get(ak) ?? { asset: row.asset, network: row.network, count: 0, amountRaw: 0n };
      t.count++;
      t.amountRaw += BigInt(row.amount_raw);
      perAsset.set(ak, t);
    }
    res.json({
      team: team.id,
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      note: "sums of signed authorizations reported by bridges (an upper bound of spend)",
      truncated: rows.length >= MAX_REPORT_ROWS,
      totals: [...perAsset.values()].map(t => ({ ...t, amountRaw: t.amountRaw.toString() })),
      byAgentDay: [...sums.values()].map(s => ({ ...s, amountRaw: s.amountRaw.toString() })),
      rows: rows.map(row => ({
        createdAt: row.created_at,
        agent: row.agent_key,
        nonce: row.nonce,
        payer: row.payer,
        payTo: row.pay_to,
        asset: row.asset,
        network: row.network,
        amountRaw: row.amount_raw,
        validBefore: row.valid_before ?? undefined,
        tool: row.tool ?? undefined,
        gateway: row.gateway_origin ?? undefined,
        paymentId: row.payment_id ?? undefined,
        txHash: row.tx_hash ?? undefined,
      })),
    });
  });

  // ---------- agents (agent-signed) ----------

  r.post("/v1/agents/join", joinAuth, (req, res) => {
    const agent = req.agent!;
    const body = parse(z.strictObject({ team: z.string(), invite: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/), label: label.optional() }), bodyOf(req), "bad_join");
    if (body.team !== agent.team) throw bad("team_mismatch", "the team does not match the signed team header");
    const invalid = () => new CloudHttpError(403, "invite_invalid", "this invite is unknown, used or expired");
    const team = teamById(agent.team);
    if (!team) throw invalid();
    const result = db.tx(() => {
      const existing = sql.prepare("SELECT state FROM team_agents WHERE team_id = ? AND public_key = ?").get(team.id, agent.publicKey) as { state: string } | undefined;
      if (existing?.state === "revoked") throw new CloudHttpError(403, "agent_revoked", "this agent key was revoked by a team admin");
      if (existing) return { already: true };
      const active = sql.prepare("SELECT COUNT(*) AS n FROM team_agents WHERE team_id = ? AND state = 'active'").get(team.id) as { n: number };
      if (Number(active.n) >= config.teams.maxAgentsPerTeam) throw new CloudHttpError(403, "team_full", `this team already has ${config.teams.maxAgentsPerTeam} agents`);
      const used = sql
        .prepare("UPDATE team_invites SET used_at = ? WHERE code_sha256 = ? AND team_id = ? AND used_at IS NULL AND expires_at > ?")
        .run(nowIso(), sha256(body.invite), team.id, nowIso());
      if (Number(used.changes) !== 1) throw invalid();
      sql
        .prepare("INSERT INTO team_agents(team_id, public_key, account_hash, label, state, joined_at) VALUES (?,?,?,?,'active',?)")
        .run(team.id, agent.publicKey, agent.accountHash, body.label ?? null, nowIso());
      return { already: false };
    });
    if (!result.already) ctx.audit(agent.publicKey, "team.agent.join", team.id, { label: body.label });
    res.status(result.already ? 200 : 201).json({ team: team.id, agent: agent.publicKey, accountHash: agent.accountHash, state: "active", already: result.already });
  });

  r.get("/v1/agents/me/policy", agentAuth, (req, res) => {
    const { team, state } = agentTeam(req, req.query.team, { active: false });
    const p = latestPolicy(team.id);
    const ent = planState(team);
    const status = { state, frozen: team.frozen === 1, policyVersion: p?.version ?? 0, entitlement: ent, serverTime: nowIso() };
    const etag = `"${sha256Hex(JSON.stringify([p?.version ?? 0, p?.signature ?? "", state, status.frozen, ent]))}"`;
    res.set("etag", etag).set("cache-control", "no-cache");
    const match = (req.get("if-none-match") ?? "").split(",").map(v => v.trim().replace(/^W\//, ""));
    if (match.includes(etag)) {
      res.status(304).end();
      return;
    }
    res.json({ policy: p ? (JSON.parse(p.policy_json) as TeamPolicyV1) : null, signature: p?.signature ?? null, signerKey: p?.signer_key ?? null, status });
  });

  r.post("/v1/agents/me/approvals", agentAuth, (req, res) => {
    const body = parse(approvalRequestSchema, bodyOf(req), "bad_request");
    const { team } = agentTeam(req, body.team, { active: true });
    if (team.frozen === 1) throw new CloudHttpError(403, "team_frozen", "the team is frozen by an admin");
    requirePlan(team);
    // Nothing to approve when the current policy refuses the payee, token or network outright.
    const current = latestPolicy(team.id);
    if (current) {
      const pol = JSON.parse(current.policy_json) as TeamPolicyV1;
      const has = (list: string[], value: string) => list.some(item => item.toLowerCase() === value.toLowerCase());
      if (!has(pol.networks, body.network) || !has(pol.allowedPayTo, body.payTo) || !has(pol.allowedAssets, body.asset)) {
        throw new CloudHttpError(403, "not_in_policy", "the team policy does not allow this payee, token or network; there is nothing to approve");
      }
    }
    const agentKey = req.agent!.publicKey;
    const request = { agent: agentKey, gateway: body.gateway, tool: body.tool, payTo: body.payTo, asset: body.asset, network: body.network, amountRaw: body.amountRaw };
    const requestSha = sha256Hex(canonicalJson(request));
    const at = nowIso();
    const out = db.tx(() => {
      expirePending(team.id);
      const reusable = sql
        .prepare(
          `SELECT a.* FROM approvals a LEFT JOIN grants g ON g.approval_id = a.id
           WHERE a.team_id = ? AND a.request_sha256 = ? AND a.agent_key = ?
             AND (a.status = 'pending' OR (a.status = 'granted' AND g.uses < g.max_uses AND g.valid_until > ?))
           ORDER BY a.created_at DESC LIMIT 1`,
        )
        .get(team.id, requestSha, agentKey, at) as ApprovalRow | undefined;
      if (reusable) return { row: reusable, created: false };
      const pending = sql
        .prepare("SELECT COUNT(*) AS n FROM approvals WHERE team_id = ? AND agent_key = ? AND status = 'pending'")
        .get(team.id, agentKey) as { n: number };
      if (Number(pending.n) >= MAX_PENDING_APPROVALS) {
        throw new CloudHttpError(429, "too_many_pending", `this agent already has ${MAX_PENDING_APPROVALS} approvals waiting; wait for an answer`);
      }
      const id = `A-${randomBytes(8).toString("hex")}`;
      const expiresAt = new Date(ctx.now().getTime() + config.teams.approvalTtlMinutes * 60_000).toISOString();
      sql
        .prepare("INSERT INTO approvals(id, team_id, agent_key, request_json, request_sha256, status, created_at, expires_at) VALUES (?,?,?,?,?,'pending',?,?)")
        .run(id, team.id, agentKey, JSON.stringify(request), requestSha, at, expiresAt);
      return { row: approvalOf(team.id, id)!, created: true };
    });
    if (out.created) ctx.audit(agentKey, "team.approval.open", team.id, { approval: out.row.id, tool: body.tool, amountRaw: body.amountRaw });
    res.status(out.created ? 201 : 200).json(approvalView(out.row));
  });

  r.get("/v1/agents/me/approvals/:aid", agentAuth, (req, res) => {
    const { team } = agentTeam(req, req.query.team, { active: false });
    expirePending(team.id);
    const a = approvalOf(team.id, String(req.params.aid));
    if (!a || a.agent_key !== req.agent!.publicKey) throw new CloudHttpError(404, "not_found", "no such approval");
    res.json(approvalView(a));
  });

  r.post("/v1/agents/me/grants/:gid/claim", agentAuth, (req, res) => {
    const { team } = agentTeam(req, req.query.team, { active: true });
    if (team.frozen === 1) throw new CloudHttpError(403, "team_frozen", "the team is frozen by an admin");
    const gid = String(req.params.gid);
    const g = sql.prepare("SELECT * FROM grants WHERE id = ? AND team_id = ?").get(gid, team.id) as GrantRow | undefined;
    const agentOf = g ? (JSON.parse(g.grant_json) as GrantV1).agent : undefined;
    if (!g || agentOf !== req.agent!.publicKey) throw new CloudHttpError(404, "not_found", "no such grant");
    const out = sql
      .prepare("UPDATE grants SET uses = uses + 1 WHERE id = ? AND team_id = ? AND uses < max_uses AND valid_until > ?")
      .run(gid, team.id, nowIso());
    if (Number(out.changes) !== 1) throw new CloudHttpError(409, "grant_used_up", "this grant is used up or expired");
    const after = sql.prepare("SELECT uses, max_uses FROM grants WHERE id = ?").get(gid) as { uses: number; max_uses: number };
    ctx.audit(req.agent!.publicKey, "team.grant.claim", team.id, { grant: gid, uses: after.uses });
    res.json({ ok: true, grant: gid, uses: after.uses, maxUses: after.max_uses });
  });

  r.post("/v1/agents/me/reports", agentAuth, (req, res) => {
    const body = parse(
      z.strictObject({ team: z.string(), items: z.array(z.unknown()).min(1).max(MAX_REPORT_ITEMS) }),
      bodyOf(req),
      "bad_report",
    );
    const { team, revokedAt } = agentTeam(req, body.team, { active: false });
    const agent = req.agent!;
    const since = new Date(ctx.now().getTime() - 86_400_000).toISOString();
    const recent = sql
      .prepare("SELECT COUNT(*) AS n FROM spend_reports WHERE team_id = ? AND agent_key = ? AND created_at > ?")
      .get(team.id, agent.publicKey, since) as { n: number };
    if (Number(recent.n) + body.items.length > MAX_REPORTS_PER_DAY) {
      throw new CloudHttpError(429, "report_cap", `at most ${MAX_REPORTS_PER_DAY} spend reports per agent per 24 hours`);
    }
    // A revoked agent may still report payments it signed before the revocation, nothing later.
    const reportDeadlineMs = revokedAt ? Date.parse(revokedAt) + REVOKED_REPORT_WINDOW_MS : undefined;
    const items = body.items.map((raw, i) => {
      const parsed = reportItemSchema.safeParse(raw);
      if (!parsed.success) throw bad("bad_report", `items.${i}.${zodReason(parsed.error)}`);
      const item = parsed.data;
      const payer = normalizeAccountHash(item.payer);
      const payTo = normalizeAccountHash(item.payTo);
      if (!payer || !payTo) throw bad("bad_report", `items.${i}: payer and payTo are account hashes`);
      if (payer !== agent.accountHash) throw new CloudHttpError(403, "payer_mismatch", `items.${i}: an agent reports only its own payments`);
      if (reportDeadlineMs !== undefined) {
        const beforeMs = validBeforeMs(item.validBefore);
        if (beforeMs === undefined || beforeMs > reportDeadlineMs) {
          throw new CloudHttpError(403, "agent_revoked", `items.${i}: this agent key was revoked; only payments signed before that can be reported`);
        }
      }
      return { ...item, payer, payTo, nonce: item.nonce.toLowerCase().replace(/^0x/, "") };
    });
    const insert = sql.prepare(
      `INSERT INTO spend_reports(team_id, agent_key, nonce, payer, pay_to, asset, network, amount_raw, valid_before, tool, gateway_origin, payment_id, tx_hash, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(team_id, nonce) DO NOTHING`,
    );
    const at = nowIso();
    const accepted = db.tx(() => {
      let n = 0;
      for (const it of items) {
        const out = insert.run(
          team.id,
          agent.publicKey,
          it.nonce,
          it.payer,
          it.payTo,
          it.asset,
          it.network,
          BigInt(it.amountRaw).toString(),
          it.validBefore === undefined ? null : String(it.validBefore),
          it.tool ?? null,
          it.gateway ?? null,
          it.paymentId ?? null,
          it.txHash?.toLowerCase() ?? null,
          at,
        );
        n += Number(out.changes);
      }
      return n;
    });
    res.json({ accepted, duplicates: items.length - accepted });
  });

  return r;
}

/** Delete spend reports older than REPORT_RETENTION_DAYS; returns how many went. */
export function pruneSpendReports(ctx: Pick<CloudContext, "db" | "now">): number {
  const cutoff = new Date(ctx.now().getTime() - REPORT_RETENTION_DAYS * 86_400_000).toISOString();
  return Number(ctx.db.sql.prepare("DELETE FROM spend_reports WHERE created_at < ?").run(cutoff).changes);
}

export const module: CloudModule = {
  routes: createTeamsRouter,
  async start(ctx) {
    const prune = () => {
      try {
        const n = pruneSpendReports(ctx);
        if (n > 0) ctx.log.info(`teams: deleted ${n} spend reports older than ${REPORT_RETENTION_DAYS} days`);
      } catch (err) {
        ctx.log.error(`teams: pruning spend reports failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    prune();
    const timer = setInterval(prune, 86_400_000);
    timer.unref();
    return { close: async () => clearInterval(timer) };
  },
};
