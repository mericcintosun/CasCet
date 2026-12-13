import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { grantText, policySha256, publicKeyFromPem, signCasperText, teamPolicyText, type GrantV1, type TeamPolicyV1 } from "@cascet/client";
import { checkArgs, CliError, type FlagKind, type ParsedArgs } from "../args.js";
import { cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS, login, readPem, type CloudEnv } from "./http.js";

/**
 * `cascet cloud team ...`: the team admin side of the control panel (design §8).
 * Policies and grants are built and signed here, with the admin's or
 * approver's own key; the server only checks and stores them.
 */

export const TEAM_ADMIN_USAGE = `usage: cascet cloud team <command> [--url=<origin>] [--key=<pem>]
  create <name> | list | show <team>
  member add <team> <publicKey> <admin|approver|viewer> | member rm <team> <publicKey>
  invite <team> [--label=<text>]
  policy publish <team> <policy.json> --key=<admin pem>
  approvals <team> [--status=pending|granted|denied|expired|all]
  approve <team> <approvalId> --key=<approver pem> [--uses=1] [--minutes=30]
  deny <team> <approvalId> [--reason=<text>]
  revoke <team> <agentPublicKey> | freeze <team> [--off]
  report <team> [--from=<ISO>] [--to=<ISO>] [--csv]`;

const FLAGS: Readonly<Record<string, FlagKind>> = Object.freeze({
  ...CLOUD_COMMON_FLAGS,
  "--label": "value",
  "--status": "value",
  "--uses": "value",
  "--minutes": "value",
  "--reason": "value",
  "--off": "switch",
  "--from": "value",
  "--to": "value",
  "--csv": "switch",
});

const enc = encodeURIComponent;

function need(value: string | undefined, what: string): string {
  if (!value) throw new CliError(`missing ${what}\n${TEAM_ADMIN_USAGE}`);
  return value;
}

function intFlag(args: ParsedArgs, name: string, fallback: number, min: number, max: number): number {
  const raw = args.flags.get(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new CliError(`${name} must be a whole number from ${min} to ${max}`);
  return n;
}

const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));

export async function run(args: ParsedArgs): Promise<void> {
  const [sub, ...rest] = args.positionals;
  if (sub === undefined || sub === "help") {
    console.log(TEAM_ADMIN_USAGE);
    return;
  }
  const max = sub === "member" ? 4 : 3;
  checkArgs({ ...args, command: `cloud team ${sub}`, positionals: rest }, FLAGS, max);
  const env = cloudEnv(args);
  switch (sub) {
    case "create": {
      const out = await cloudFetch(env, "POST", "/v1/teams", { name: need(rest[0], "<name>") });
      console.log(`✅ team ${String(out.id)} created; your key is its admin`);
      return;
    }
    case "list": {
      const out = await cloudFetch<{ teams: Array<Record<string, unknown>> }>(env, "GET", "/v1/teams");
      if (out.teams.length === 0) console.log("no teams");
      for (const t of out.teams) console.log(`${String(t.id)}  ${String(t.name)}  ${t.owner ? "owner" : String(t.role ?? "")}${t.frozen ? "  FROZEN" : ""}`);
      return;
    }
    case "show":
      print(await cloudFetch(env, "GET", `/v1/teams/${enc(need(rest[0], "<team>"))}`));
      return;
    case "member": {
      const [action, team, key, role] = rest;
      if (action === "add") {
        const out = await cloudFetch(env, "POST", `/v1/teams/${enc(need(team, "<team>"))}/members`, { publicKey: need(key, "<publicKey>"), role: need(role, "<role>") });
        console.log(out.unchanged ? `ℹ️  ${String(out.note)}` : `✅ ${String(out.publicKey)} is now ${String(out.role)}`);
        return;
      }
      if (action === "rm") {
        await cloudFetch(env, "DELETE", `/v1/teams/${enc(need(team, "<team>"))}/members/${enc(need(key, "<publicKey>"))}`);
        console.log(`✅ removed ${key}`);
        return;
      }
      throw new CliError(`member add|rm\n${TEAM_ADMIN_USAGE}`);
    }
    case "invite": {
      const label = args.flags.get("--label");
      const out = await cloudFetch(env, "POST", `/v1/teams/${enc(need(rest[0], "<team>"))}/invites`, label ? { label } : {});
      console.log(`invite code (shown once, valid until ${String(out.expiresAt)}):\n${String(out.code)}`);
      console.log(`agent: cascet team join ${env.url} --team=${String(out.team)} --invite=${String(out.code)}`);
      return;
    }
    case "policy": {
      if (rest[0] !== "publish") throw new CliError(`policy publish <team> <policy.json>\n${TEAM_ADMIN_USAGE}`);
      await publishPolicy(env, need(rest[1], "<team>"), need(rest[2], "<policy.json>"));
      return;
    }
    case "approvals": {
      const status = args.flags.get("--status") ?? "pending";
      const out = await cloudFetch<{ approvals: Array<Record<string, any>> }>(env, "GET", `/v1/teams/${enc(need(rest[0], "<team>"))}/approvals?status=${enc(status)}`);
      if (out.approvals.length === 0) console.log(`no ${status} approvals`);
      for (const a of out.approvals) {
        const r = a.request ?? {};
        console.log(`${a.id}  ${a.status}  agent ${a.agent}  ${r.tool} @ ${r.gateway}  ${r.amountRaw} of ${r.asset} to ${r.payTo}  expires ${a.expiresAt}`);
      }
      return;
    }
    case "approve":
      await approve(env, need(rest[0], "<team>"), need(rest[1], "<approvalId>"), intFlag(args, "--uses", 1, 1, 10), intFlag(args, "--minutes", 30, 1, 60));
      return;
    case "deny": {
      const reason = args.flags.get("--reason");
      await cloudFetch(env, "POST", `/v1/teams/${enc(need(rest[0], "<team>"))}/approvals/${enc(need(rest[1], "<approvalId>"))}/deny`, reason ? { reason } : {});
      console.log(`✅ denied ${rest[1]}`);
      return;
    }
    case "revoke":
      await cloudFetch(env, "POST", `/v1/teams/${enc(need(rest[0], "<team>"))}/agents/${enc(need(rest[1], "<agentPublicKey>"))}/revoke`, {});
      console.log(`✅ revoked ${rest[1]}; its bridge refuses team payments from its next status check`);
      return;
    case "freeze": {
      const frozen = !args.flags.has("--off");
      await cloudFetch(env, "POST", `/v1/teams/${enc(need(rest[0], "<team>"))}/freeze`, { frozen });
      console.log(frozen ? `✅ team ${rest[0]} frozen` : `✅ team ${rest[0]} unfrozen`);
      return;
    }
    case "report":
      await report(env, need(rest[0], "<team>"), args);
      return;
    default:
      throw new CliError(`unknown team command "${sub}"\n${TEAM_ADMIN_USAGE}`);
  }
}

/** Default policy lifetime when the file sets no expiresAt (the protocol allows at most 30 days). */
export const DEFAULT_POLICY_DAYS = 7;

/** Fill the fixed fields, take the next version from the server, sign the policy text locally, upload. */
async function publishPolicy(env: CloudEnv, team: string, file: string): Promise<void> {
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch (err) {
    throw new CliError(`cannot read the policy file ${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) throw new CliError("the policy file must hold one JSON object");
  if (doc.team !== undefined && doc.team !== team) throw new CliError(`the policy file names team ${String(doc.team)}, not ${team}`);
  if (doc.origin !== undefined && doc.origin !== env.url) throw new CliError(`the policy file names origin ${String(doc.origin)}, not ${env.url}`);
  const pem = readPem(env);
  const signerKey = publicKeyFromPem(pem, env.keyAlgorithm);
  const info = await cloudFetch<{ policyVersion?: number }>(env, "GET", `/v1/teams/${encodeURIComponent(team)}`);
  const issuedAt = typeof doc.issuedAt === "string" ? doc.issuedAt : new Date().toISOString();
  const policy = {
    statusMaxAgeSeconds: 300,
    maxStalenessSeconds: 1800,
    issuedAt,
    // Short by default: a leaked admin key or a rolled-back policy stays usable for at most this long.
    expiresAt: new Date(Date.parse(issuedAt) + DEFAULT_POLICY_DAYS * 86_400_000).toISOString(),
    ...doc,
    type: "cascet.team-policy",
    v: 1,
    team,
    origin: env.url,
    version: Number(info.policyVersion ?? 0) + 1,
  } as TeamPolicyV1;
  if (!Array.isArray(policy.admins) || !policy.admins.includes(signerKey)) {
    throw new CliError(`your key ${signerKey} is not listed in the policy's admins; the server would refuse it`);
  }
  if (typeof policy.expiresAt !== "string" || !Number.isFinite(Date.parse(policy.expiresAt))) {
    throw new CliError("expiresAt must be an ISO date, at most 30 days after issuedAt (default: 7 days)");
  }
  const text = teamPolicyText({ origin: env.url, team, version: policy.version, expires: policy.expiresAt, policySha256: policySha256(policy) });
  const signature = signCasperText(pem, env.keyAlgorithm, text);
  const out = await cloudFetch(env, "POST", `/v1/teams/${encodeURIComponent(team)}/policies`, { policy, signature, signerKey });
  console.log(`✅ policy v${String(out.version)} published for ${team} (expires ${String(out.expiresAt)}), signed by ${signerKey}`);
}

/** Fetch the request, build the grant from it, show it, sign grantText locally, upload. */
async function approve(env: CloudEnv, team: string, approvalId: string, uses: number, minutes: number): Promise<void> {
  const a = await cloudFetch<Record<string, any>>(env, "GET", `/v1/teams/${encodeURIComponent(team)}/approvals/${encodeURIComponent(approvalId)}`);
  if (a.status !== "pending") throw new CliError(`approval ${approvalId} is ${String(a.status)}, not pending`);
  const r = (a.request ?? {}) as Record<string, string>;
  const grant: GrantV1 = {
    type: "cascet.grant",
    v: 1,
    origin: env.url,
    team,
    grant: `G-${randomBytes(8).toString("hex")}`,
    approval: approvalId,
    agent: String(a.agent),
    gateway: String(r.gateway),
    tool: String(r.tool),
    payTo: String(r.payTo),
    asset: String(r.asset),
    network: String(r.network),
    maxAmountRaw: String(r.amountRaw),
    uses,
    validUntil: new Date(Date.now() + minutes * 60_000).toISOString(),
  };
  const pem = readPem(env);
  const signerKey = publicKeyFromPem(pem, env.keyAlgorithm);
  if (signerKey === grant.agent) throw new CliError("an agent cannot approve its own request");
  console.log(`approving ${approvalId}: agent ${grant.agent}\n  ${grant.tool} @ ${grant.gateway}\n  up to ${grant.maxAmountRaw} of ${grant.asset} to ${grant.payTo} on ${grant.network}\n  ${uses} use(s), valid until ${grant.validUntil}`);
  const signature = signCasperText(pem, env.keyAlgorithm, grantText(grant));
  await cloudFetch(env, "POST", `/v1/teams/${encodeURIComponent(team)}/approvals/${encodeURIComponent(approvalId)}/grant`, { grant, signature, signerKey });
  console.log(`✅ granted ${approvalId} (grant ${grant.grant})`);
}

async function report(env: CloudEnv, team: string, args: ParsedArgs): Promise<void> {
  const query = new URLSearchParams();
  const from = args.flags.get("--from");
  const to = args.flags.get("--to");
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const path = `/v1/teams/${encodeURIComponent(team)}/reports`;
  if (!args.flags.has("--csv")) {
    const out = await cloudFetch<Record<string, any>>(env, "GET", `${path}?${query}`);
    console.log(`${out.team}: ${out.from} → ${out.to} (${out.note})`);
    for (const t of out.totals ?? []) console.log(`  total ${t.amountRaw} of ${t.asset} on ${t.network} in ${t.count} payment(s)`);
    for (const s of out.byAgentDay ?? []) console.log(`  ${s.day}  agent ${s.agent}  ${s.amountRaw} of ${s.asset} to ${s.payTo} (${s.count})`);
    return;
  }
  query.set("format", "csv");
  const { token } = await login(env);
  let res: Response;
  try {
    res = await fetch(`${env.url}${path}?${query}`, { headers: { authorization: `Bearer ${token}` }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new CliError(`cannot reach CasCet Cloud: ${String(err)}`);
  }
  const text = await res.text();
  if (!res.ok) throw new CliError(`CasCet Cloud answered HTTP ${res.status}: ${text.slice(0, 300)}`);
  process.stdout.write(text);
}
