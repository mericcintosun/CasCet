import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { grantText, policySha256, signAgentRequest, signCasperText, teamPolicyText, type GrantV1, type TeamPolicyV1 } from "@cascet/client";
import { signIn, tempCloud, TEST_WCSPR, throwawayKey, type TempCloud, type ThrowawayKey } from "../testing.js";

let clock = Date.now();
const now = () => new Date(clock);
const MIN = 60_000;

let cloud: TempCloud;
const owner = throwawayKey("ed25519");
const owner2 = throwawayKey("secp256k1");
const approver = throwawayKey("ed25519");
const viewer = throwawayKey("ed25519");
const agentA = throwawayKey("ed25519");
const agentB = throwawayKey("secp256k1");
const agentC = throwawayKey("ed25519");
const SELLER = `00${"bb".repeat(32)}`;
let ownerToken: string;
let owner2Token: string;
let approverToken: string;
let viewerToken: string;
let team1: string;
let team2: string;

type Res = { status: number; body: any; headers: Headers };

async function api(token: string | undefined, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> {
  const h: Record<string, string> = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (body !== undefined) h["content-type"] = "application/json";
  const res = await fetch(`${cloud.url}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    // CSV or empty
  }
  return { status: res.status, body: parsed, headers: res.headers };
}

function agentHeaders(key: ThrowawayKey, team: string, method: string, path: string, payload = "", at = now()): Record<string, string> {
  return signAgentRequest({ pem: key.pem, algorithm: key.algorithm, origin: cloud.url, team, method, path, body: payload, now: at });
}

async function agent(key: ThrowawayKey, team: string, method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Res> {
  const payload = body === undefined ? "" : JSON.stringify(body);
  return api(undefined, method, path, body, { ...agentHeaders(key, team, method, path, payload), ...extra });
}

function makePolicy(team: string, version: number, over: Partial<TeamPolicyV1> = {}): TeamPolicyV1 {
  return {
    type: "cascet.team-policy",
    v: 1,
    team,
    origin: cloud.url,
    version,
    issuedAt: now().toISOString(),
    expiresAt: new Date(clock + 7 * 24 * 60 * MIN).toISOString(),
    statusMaxAgeSeconds: 300,
    maxStalenessSeconds: 1800,
    networks: ["casper:casper-test"],
    allowedPayTo: [SELLER],
    allowedAssets: [TEST_WCSPR],
    maxPerCallRaw: { [TEST_WCSPR]: "1000000000" },
    approvalAboveRaw: { [TEST_WCSPR]: "100" },
    admins: [owner.publicKey],
    approvers: [approver.publicKey, agentA.publicKey],
    ...over,
  };
}

function signPolicy(key: ThrowawayKey, policy: TeamPolicyV1, textTeam = policy.team, textOrigin = cloud.url): string {
  const text = teamPolicyText({ origin: textOrigin, team: textTeam, version: policy.version, expires: policy.expiresAt, policySha256: policySha256(policy) });
  return signCasperText(key.pem, key.algorithm, text);
}

const publish = (token: string, team: string, policy: TeamPolicyV1, signer: ThrowawayKey, signature = signPolicy(signer, policy)) =>
  api(token, "POST", `/v1/teams/${team}/policies`, { policy, signature, signerKey: signer.publicKey });

function makeGrant(team: string, approval: { id: string; agent: string; request: Record<string, string> }, over: Partial<GrantV1> = {}): GrantV1 {
  const r = approval.request;
  return {
    type: "cascet.grant",
    v: 1,
    origin: cloud.url,
    team,
    grant: `G-${randomBytes(8).toString("hex")}`,
    approval: approval.id,
    agent: approval.agent,
    gateway: r.gateway!,
    tool: r.tool!,
    payTo: r.payTo!,
    asset: r.asset!,
    network: r.network!,
    maxAmountRaw: r.amountRaw!,
    uses: 1,
    validUntil: new Date(clock + 30 * MIN).toISOString(),
    ...over,
  };
}

const grantBody = (grant: GrantV1, signer: ThrowawayKey) => ({ grant, signature: signCasperText(signer.pem, signer.algorithm, grantText(grant)), signerKey: signer.publicKey });

const approvalRequest = (team: string, amountRaw = "500", tool = "quote") => ({
  team,
  gateway: "https://gw.example.com/mcp",
  tool,
  payTo: SELLER,
  asset: TEST_WCSPR,
  network: "casper:casper-test",
  amountRaw,
});

async function invite(token: string, team: string): Promise<string> {
  const res = await api(token, "POST", `/v1/teams/${team}/invites`, { label: "bot" });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.code as string;
}

before(async () => {
  cloud = await tempCloud({ teams: { enabled: true, maxAgentsPerTeam: 10, approvalTtlMinutes: 30 } }, { now });
  ownerToken = await signIn(cloud, owner);
  owner2Token = await signIn(cloud, owner2);
  approverToken = await signIn(cloud, approver);
  viewerToken = await signIn(cloud, viewer);
  const until = new Date(clock + 90 * 24 * 60 * MIN).toISOString();
  for (const [key, ref] of [
    [owner, "t:1"],
    [owner2, "t:2"],
  ] as const) {
    cloud.ctx.ledger.grantPeriod({ accountId: cloud.ctx.ledger.accountForKey(key.publicKey), product: "team", source: "pilot", until, ref });
  }
});
after(async () => {
  await cloud.close();
});

describe("teams: create and members", () => {
  it("needs a team plan to create a team", async () => {
    const res = await api(approverToken, "POST", "/v1/teams", { name: "no plan" });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "plan_inactive");
  });

  it("creates teams; the creator key is an admin", async () => {
    const a = await api(ownerToken, "POST", "/v1/teams", { name: "Team one" });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    team1 = a.body.id;
    const b = await api(owner2Token, "POST", "/v1/teams", { name: "Team two" });
    team2 = b.body.id;
    // The team plan is per team: a second team needs a second plan.
    const extra = await api(ownerToken, "POST", "/v1/teams", { name: "Team three" });
    assert.equal(extra.status, 403);
    assert.equal(extra.body.error.code, "plan_limit");
    assert.equal((await api(ownerToken, "POST", `/v1/teams/${team1}/members`, { publicKey: approver.publicKey, role: "approver" })).status, 200);
    assert.equal((await api(ownerToken, "POST", `/v1/teams/${team1}/members`, { publicKey: viewer.publicKey, role: "viewer" })).status, 200);
    const down = await api(ownerToken, "POST", `/v1/teams/${team1}/members`, { publicKey: owner.publicKey, role: "approver" });
    assert.equal(down.body.role, "admin", "an admin is never silently downgraded");
    const show = await api(ownerToken, "GET", `/v1/teams/${team1}`);
    assert.equal(show.body.members.length, 3);
    assert.equal(show.body.policyVersion, 0);
    // A viewer cannot add members or invite.
    assert.equal((await api(viewerToken, "POST", `/v1/teams/${team1}/members`, { publicKey: agentC.publicKey, role: "admin" })).status, 403);
    assert.equal((await api(viewerToken, "POST", `/v1/teams/${team1}/invites`, {})).status, 403);
  });
});

describe("teams: policy publish", () => {
  it("accepts a valid admin-signed policy and refuses stale versions", async () => {
    const ok = await publish(ownerToken, team1, makePolicy(team1, 1), owner);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    const same = await publish(ownerToken, team1, makePolicy(team1, 1), owner);
    assert.equal(same.status, 409);
    assert.equal(same.body.error.code, "stale_version");
    const ok2 = await publish(ownerToken, team1, makePolicy(team1, 2), owner);
    assert.equal(ok2.status, 201);
    const older = await publish(ownerToken, team1, makePolicy(team1, 1), owner);
    assert.equal(older.status, 409);
  });

  it("refuses a signer that is not an admin member, or not in policy.admins", async () => {
    // approver is listed in admins but is only an approver member.
    const p = makePolicy(team1, 10, { admins: [owner.publicKey, approver.publicKey] });
    const res = await publish(ownerToken, team1, p, approver);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "signer_not_admin");
    // owner is an admin member but not listed in this policy's admins.
    const p2 = makePolicy(team1, 10, { admins: [approver.publicKey] });
    const res2 = await publish(ownerToken, team1, p2, owner);
    assert.equal(res2.body.error.code, "signer_not_listed");
    // a viewer session cannot publish at all
    assert.equal((await publish(viewerToken, team1, makePolicy(team1, 10), owner)).status, 403);
  });

  it("refuses forged signatures, wrong team and wrong origin", async () => {
    const p = makePolicy(team1, 11);
    const forged = await publish(ownerToken, team1, p, owner, signPolicy(agentC, p));
    assert.equal(forged.status, 403);
    assert.equal(forged.body.error.code, "bad_signature");
    // Signature over a different version than the document.
    const tampered = { ...p, maxPerCallRaw: { [TEST_WCSPR]: "999999999999" } };
    assert.equal((await publish(ownerToken, team1, tampered, owner, signPolicy(owner, p))).body.error.code, "bad_signature");
    const wrongTeam = makePolicy(team2, 11);
    const r1 = await publish(ownerToken, team1, wrongTeam, owner);
    assert.equal(r1.body.error.code, "wrong_team");
    const wrongOrigin = makePolicy(team1, 11, { origin: "https://evil.example.com" });
    const r2 = await publish(ownerToken, team1, wrongOrigin, owner, signPolicy(owner, wrongOrigin, team1, "https://evil.example.com"));
    assert.equal(r2.body.error.code, "wrong_origin");
    // Policy for team1 published into team2 by team2's owner: owner is not a member there.
    const cross = await publish(owner2Token, team2, makePolicy(team2, 1), owner);
    assert.equal(cross.body.error.code, "signer_not_admin");
    // Shape: unknown field, too long, bad staleness.
    assert.equal((await publish(ownerToken, team1, { ...p, extra: 1 } as unknown as TeamPolicyV1, owner)).body.error.code, "bad_policy");
    const long = makePolicy(team1, 11, { expiresAt: new Date(clock + 31 * 24 * 60 * MIN).toISOString() });
    assert.equal((await publish(ownerToken, team1, long, owner)).body.error.code, "bad_policy");
  });
});

describe("teams: invites and agent requests", () => {
  it("an invite works once", async () => {
    const code = await invite(ownerToken, team1);
    const a = await agent(agentA, team1, "POST", "/v1/agents/join", { team: team1, invite: code, label: "A" });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    assert.equal(a.body.accountHash, agentA.accountHash);
    const b = await agent(agentB, team1, "POST", "/v1/agents/join", { team: team1, invite: code, label: "B" });
    assert.equal(b.status, 403);
    assert.equal(b.body.error.code, "invite_invalid");
    // B joins with its own invite; C joins team2.
    assert.equal((await agent(agentB, team1, "POST", "/v1/agents/join", { team: team1, invite: await invite(ownerToken, team1) })).status, 201);
    const c2 = await invite(owner2Token, team2);
    assert.equal((await agent(agentC, team1, "POST", "/v1/agents/join", { team: team1, invite: c2 })).status, 403, "team2 invite does not open team1");
    assert.equal((await agent(agentC, team2, "POST", "/v1/agents/join", { team: team2, invite: c2 })).status, 201);
  });

  it("refuses unsigned, tampered, stale and replayed agent requests", async () => {
    const path = `/v1/agents/me/policy?team=${team1}`;
    assert.equal((await api(undefined, "GET", path)).status, 401);
    const tampered = agentHeaders(agentA, team1, "GET", `/v1/agents/me/policy?team=${team2}`);
    assert.equal((await api(undefined, "GET", path, undefined, tampered)).status, 401);
    const stale = agentHeaders(agentA, team1, "GET", path, "", new Date(clock - 10 * MIN));
    assert.equal((await api(undefined, "GET", path, undefined, stale)).status, 401);
    const good = agentHeaders(agentA, team1, "GET", path);
    assert.equal((await api(undefined, "GET", path, undefined, good)).status, 200);
    assert.equal((await api(undefined, "GET", path, undefined, good)).status, 401, "replay refused");
    // Forged: agentB's key header with agentA's signature.
    const forged = { ...agentHeaders(agentA, team1, "GET", path), "x-cascet-agent": agentB.publicKey };
    assert.equal((await api(undefined, "GET", path, undefined, forged)).status, 401);
    // Signed body differs from the sent body.
    const join = agentHeaders(agentC, team1, "POST", "/v1/agents/join", JSON.stringify({ team: team1, invite: "x".repeat(22) }));
    const res = await api(undefined, "POST", "/v1/agents/join", { team: team1, invite: "y".repeat(22) }, join);
    assert.equal(res.status, 401);
    // Not enrolled.
    assert.equal((await agent(agentC, team1, "GET", `/v1/agents/me/policy?team=${team1}`)).status, 403);
  });

  it("serves the policy, signature, signer and status with an ETag", async () => {
    const path = `/v1/agents/me/policy?team=${team1}`;
    const res = await agent(agentA, team1, "GET", path);
    assert.equal(res.status, 200);
    assert.equal(res.body.policy.version, 2);
    assert.equal(res.body.signerKey, owner.publicKey);
    const text = teamPolicyText({ origin: cloud.url, team: team1, version: 2, expires: res.body.policy.expiresAt, policySha256: policySha256(res.body.policy) });
    const { verifyCasperText } = await import("@cascet/client");
    assert.ok(verifyCasperText(owner.publicKey, text, res.body.signature), "the served policy still verifies");
    assert.deepEqual(Object.keys(res.body.status).sort(), ["entitlement", "frozen", "policyVersion", "serverTime", "state"]);
    assert.equal(res.body.status.state, "active");
    assert.equal(res.body.status.entitlement, "pilot");
    const etag = res.headers.get("etag");
    assert.ok(etag);
    const again = await agent(agentA, team1, "GET", path, undefined, { "if-none-match": etag });
    assert.equal(again.status, 304);
    // The team query must match the signed team header.
    assert.equal((await agent(agentA, team1, "GET", `/v1/agents/me/policy?team=${team2}`)).status, 400);
  });
});

describe("teams: approvals and grants", () => {
  it("reuses an identical open request", async () => {
    const one = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1));
    assert.equal(one.status, 201, JSON.stringify(one.body));
    assert.match(one.body.id, /^A-[0-9a-f]{16}$/);
    const two = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1));
    assert.equal(two.status, 200);
    assert.equal(two.body.id, one.body.id);
    const other = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "501"));
    assert.notEqual(other.body.id, one.body.id);
    const inbox = await api(viewerToken, "GET", `/v1/teams/${team1}/approvals`);
    assert.equal(inbox.body.approvals.length, 2);
  });

  it("refuses to open an approval for a payee, token or network the current policy does not list", async () => {
    for (const change of [{ payTo: `00${"9a".repeat(32)}` }, { asset: "9a".repeat(32) }, { network: "casper:casper" }]) {
      const res = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", { ...approvalRequest(team1, "777"), ...change });
      assert.equal(res.status, 403, JSON.stringify(res.body));
      assert.equal(res.body.error.code, "not_in_policy");
    }
  });

  it("refuses self-approval, non-approvers and mismatched grants; grants once", async () => {
    const opened = await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "700"));
    const a = opened.body;
    const path = `/v1/teams/${team1}/approvals/${a.id}/grant`;
    // agentA is listed as an approver in the policy, but cannot approve itself.
    const self = await api(ownerToken, "POST", path, grantBody(makeGrant(team1, a), agentA));
    assert.equal(self.status, 403);
    assert.equal(self.body.error.code, "self_approval");
    const nonApprover = await api(ownerToken, "POST", path, grantBody(makeGrant(team1, a), viewer));
    assert.equal(nonApprover.body.error.code, "signer_not_approver");
    const tooMany = await api(approverToken, "POST", path, grantBody(makeGrant(team1, a, { uses: 11 }), approver));
    assert.equal(tooMany.status, 400);
    const tooLong = await api(approverToken, "POST", path, grantBody(makeGrant(team1, a, { validUntil: new Date(clock + 61 * MIN).toISOString() }), approver));
    assert.equal(tooLong.body.error.code, "grant_too_long");
    const wrongTool = await api(approverToken, "POST", path, grantBody(makeGrant(team1, a, { tool: "other" }), approver));
    assert.equal(wrongTool.body.error.code, "grant_mismatch");
    const g = makeGrant(team1, a);
    const forged = { ...grantBody(g, approver), signature: signCasperText(approver.pem, approver.algorithm, grantText({ ...g, uses: 5 })) };
    assert.equal((await api(approverToken, "POST", path, forged)).body.error.code, "bad_signature");
    // A viewer session cannot grant.
    assert.equal((await api(viewerToken, "POST", path, grantBody(g, approver))).status, 403);
    const ok = await api(approverToken, "POST", path, grantBody(g, approver));
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.status, "granted");
    const twice = await api(approverToken, "POST", path, grantBody(makeGrant(team1, a), approver));
    assert.equal(twice.status, 409);

    // The agent sees the grant, and an identical request returns the granted approval.
    const seen = await agent(agentA, team1, "GET", `/v1/agents/me/approvals/${a.id}?team=${team1}`);
    assert.equal(seen.body.status, "granted");
    assert.equal(seen.body.grant.grant, g.grant);
    assert.equal(seen.body.signerKey, approver.publicKey);
    const reuse = await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "700"));
    assert.equal(reuse.body.id, a.id);
    // Another agent cannot read or claim it.
    assert.equal((await agent(agentB, team1, "GET", `/v1/agents/me/approvals/${a.id}?team=${team1}`)).status, 404);
    assert.equal((await agent(agentB, team1, "POST", `/v1/agents/me/grants/${g.grant}/claim?team=${team1}`)).status, 404);

    // Exactly one of two concurrent claims on a 1-use grant succeeds.
    const claimPath = `/v1/agents/me/grants/${g.grant}/claim?team=${team1}`;
    const results = await Promise.all([agent(agentA, team1, "POST", claimPath), agent(agentA, team1, "POST", claimPath)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    // Once used up, an identical request opens a new approval.
    const fresh = await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "700"));
    assert.notEqual(fresh.body.id, a.id);
  });

  it("expires approvals after approvalTtlMinutes", async () => {
    const opened = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "900", "slow"));
    const a = opened.body;
    clock += 31 * MIN;
    const seen = await agent(agentB, team1, "GET", `/v1/agents/me/approvals/${a.id}?team=${team1}`);
    assert.equal(seen.body.status, "expired");
    const late = await api(approverToken, "POST", `/v1/teams/${team1}/approvals/${a.id}/grant`, grantBody(makeGrant(team1, a), approver));
    assert.equal(late.status, 409);
    const reopened = await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "900", "slow"));
    assert.notEqual(reopened.body.id, a.id);
    // Deny works on a pending one.
    const denied = await api(approverToken, "POST", `/v1/teams/${team1}/approvals/${reopened.body.id}/deny`, { reason: "no" });
    assert.equal(denied.body.status, "denied");
  });

  it("revoked agents keep reading their status but cannot open approvals; frozen teams refuse approvals", async () => {
    assert.equal((await api(ownerToken, "POST", `/v1/teams/${team1}/agents/${agentB.publicKey}/revoke`)).status, 200);
    const status = await agent(agentB, team1, "GET", `/v1/agents/me/policy?team=${team1}`);
    assert.equal(status.body.status.state, "revoked");
    assert.equal((await agent(agentB, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1))).body.error.code, "agent_revoked");
    // A revoked agent may report payments signed before the revocation, never later ones.
    const report = (validBefore: string) => ({
      team: team1,
      items: [{ nonce: randomBytes(32).toString("hex"), payer: agentB.accountHash, payTo: SELLER, asset: TEST_WCSPR, network: "casper:casper-test", amountRaw: "1", validBefore }],
    });
    const nowS = Math.floor(clock / 1000);
    assert.equal((await agent(agentB, team1, "POST", "/v1/agents/me/reports", report(String(nowS + 60)))).status, 200);
    const late = await agent(agentB, team1, "POST", "/v1/agents/me/reports", report(String(nowS + 7200)));
    assert.equal(late.status, 403);
    assert.equal(late.body.error.code, "agent_revoked");
    cloud.ctx.db.sql.prepare("DELETE FROM spend_reports WHERE agent_key = ?").run(agentB.publicKey);
    assert.equal((await api(ownerToken, "POST", `/v1/teams/${team1}/freeze`, {})).body.frozen, true);
    assert.equal((await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "1"))).body.error.code, "team_frozen");
    assert.equal((await agent(agentA, team1, "GET", `/v1/agents/me/policy?team=${team1}`)).body.status.frozen, true);
    assert.equal((await api(ownerToken, "POST", `/v1/teams/${team1}/freeze`, { frozen: false })).body.frozen, false);
  });
});

describe("teams: caps", () => {
  it("an agent holds at most 10 pending approvals", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, String(3000 + i)))).status);
    assert.ok(codes.includes(429), JSON.stringify(codes));
    const pending = cloud.ctx.db.sql
      .prepare("SELECT COUNT(*) AS n FROM approvals WHERE team_id = ? AND agent_key = ? AND status = 'pending'")
      .get(team1, agentA.publicKey) as { n: number };
    assert.equal(Number(pending.n), 10);
    cloud.ctx.db.sql.prepare("UPDATE approvals SET status = 'denied' WHERE team_id = ? AND agent_key = ? AND status = 'pending'").run(team1, agentA.publicKey);
  });
});

describe("teams: reports", () => {
  const item = (amountRaw: string, nonce = randomBytes(32).toString("hex")) => ({
    nonce,
    payer: agentA.accountHash,
    payTo: SELLER,
    asset: TEST_WCSPR,
    network: "casper:casper-test",
    amountRaw,
    tool: "quote",
    gateway: "https://gw.example.com/mcp",
  });

  it("are idempotent by (team, nonce), summed with BigInt and exported as CSV", async () => {
    const big = "123456789012345678901234567890";
    const items = [item(big), item("10")];
    const first = await agent(agentA, team1, "POST", "/v1/agents/me/reports", { team: team1, items });
    assert.deepEqual(first.body, { accepted: 2, duplicates: 0 });
    const again = await agent(agentA, team1, "POST", "/v1/agents/me/reports", { team: team1, items: [...items, item("5")] });
    assert.deepEqual(again.body, { accepted: 1, duplicates: 2 });
    // An agent reports only its own payments.
    const other = await agent(agentA, team1, "POST", "/v1/agents/me/reports", { team: team1, items: [{ ...item("1"), payer: agentB.accountHash }] });
    assert.equal(other.status, 403);
    // team2's agent reports into team2 (same nonce space is per team).
    const c = { ...item("77", items[0]!.nonce), payer: agentC.accountHash };
    assert.deepEqual((await agent(agentC, team2, "POST", "/v1/agents/me/reports", { team: team2, items: [c] })).body, { accepted: 1, duplicates: 0 });

    const report = await api(viewerToken, "GET", `/v1/teams/${team1}/reports`);
    assert.equal(report.status, 200);
    assert.equal(report.body.rows.length, 3);
    assert.equal(report.body.totals.length, 1);
    assert.equal(report.body.totals[0].amountRaw, (BigInt(big) + 15n).toString());
    assert.equal(report.body.byAgentDay[0].agent, agentA.publicKey);
    const csv = await api(ownerToken, "GET", `/v1/teams/${team1}/reports?format=csv`);
    assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
    const lines = String(csv.body).trim().split("\r\n");
    assert.equal(lines[0], "created_at,day,agent_key,payer,pay_to,asset,network,amount_raw,tool,gateway,nonce,payment_id,tx_hash,valid_before");
    assert.equal(lines.length, 4);
    assert.ok(!String(csv.body).includes(agentC.publicKey));
  });
});

describe("teams: isolation, lapsed plan, no key material", () => {
  it("never shows another team's data", async () => {
    assert.equal((await api(owner2Token, "GET", `/v1/teams/${team1}`)).status, 404);
    assert.equal((await api(owner2Token, "GET", `/v1/teams/${team1}/reports`)).status, 404);
    assert.equal((await api(owner2Token, "GET", `/v1/teams/${team1}/approvals?status=all`)).status, 404);
    assert.equal((await api(owner2Token, "POST", `/v1/teams/${team1}/invites`, {})).status, 404);
    const list = await api(owner2Token, "GET", "/v1/teams");
    assert.deepEqual(
      list.body.teams.map((t: { id: string }) => t.id),
      [team2],
    );
    const r2 = await api(owner2Token, "GET", `/v1/teams/${team2}/reports`);
    assert.equal(r2.body.rows.length, 1);
    assert.equal(r2.body.rows[0].agent, agentC.publicKey);
    assert.equal((await api(owner2Token, "GET", `/v1/teams/${team2}/approvals?status=all`)).body.approvals.length, 0);
    // A team1 agent signing for team2 is not enrolled there.
    assert.equal((await agent(agentA, team2, "GET", `/v1/agents/me/policy?team=${team2}`)).status, 403);
    // The approver of team1 sees team1 only.
    const approverTeams = await api(approverToken, "GET", "/v1/teams");
    assert.deepEqual(
      approverTeams.body.teams.map((t: { id: string }) => t.id),
      [team1],
    );
  });

  it("a lapsed plan refuses approvals and new policy versions but still serves the policy", async () => {
    // team1's plan ends: remove the owner's entitlement rows (test only).
    const accountId = cloud.ctx.ledger.accountForKey(owner.publicKey);
    cloud.ctx.db.sql.prepare("DELETE FROM entitlements WHERE account_id = ?").run(accountId);
    const res = await agent(agentA, team1, "POST", "/v1/agents/me/approvals", approvalRequest(team1, "42"));
    assert.equal(res.status, 403);
    assert.equal(res.body.error.message, "team plan not active");
    assert.equal((await publish(ownerToken, team1, makePolicy(team1, 3), owner)).status, 403);
    const fetched = await agent(agentA, team1, "GET", `/v1/agents/me/policy?team=${team1}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.policy.version, 2);
    assert.equal(fetched.body.status.entitlement, "none");
  });

  it("stores only public keys and signatures", () => {
    const sql = cloud.ctx.db.sql;
    const tables = ["teams", "team_members", "team_invites", "team_agents", "team_policies", "approvals", "grants", "spend_reports", "audit_log"];
    const dump = tables.map(t => JSON.stringify(sql.prepare(`SELECT * FROM ${t}`).all())).join("\n");
    assert.ok(!dump.includes("PRIVATE KEY"));
    for (const key of [owner, approver, agentA, agentB, agentC]) {
      const body = key.pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
      assert.ok(!dump.includes(body), "no PEM body is stored");
    }
    // Invite codes are stored only as sha256.
    const invites = sql.prepare("SELECT code_sha256 FROM team_invites").all() as Array<{ code_sha256: string }>;
    assert.ok(invites.every(i => /^[0-9a-f]{64}$/.test(i.code_sha256)));
  });
});

describe("teams: disabled", () => {
  it("answers 404 when teams.enabled is false", async () => {
    const off = await tempCloud();
    try {
      const res = await fetch(`${off.url}/v1/teams`);
      assert.equal(res.status, 404);
    } finally {
      await off.close();
    }
  });
});
