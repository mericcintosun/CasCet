import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { clientSignerFromPem } from "../casper-scheme.js";
import { SpendPolicy } from "../policy.js";
import { createPayingFetch, createPaymentClient, PaymentRefusedError, type PaymentInfo, type TeamGateDecision } from "../paying-fetch.js";
import { createTeamGate, type TeamGate } from "./gate.js";
import { TeamLedger } from "./ledger.js";
import { acceptPolicy, effectiveLimits } from "./policy.js";
import {
  ASSET,
  makePolicy,
  NETWORK,
  OTHER_ASSET,
  OTHER_SELLER,
  SELLER,
  signPolicy,
  startFakePanel,
  TEAM,
  testKey,
  type FakePanel,
  type TestKey,
} from "./fake-panel.test.js";

const admin = testKey();
const approver = testKey();
const agent = testKey();
const stranger = testKey();

let panel: FakePanel;
let dir: string;
const gates: TeamGate[] = [];

before(async () => {
  panel = await startFakePanel();
});
after(async () => {
  await panel.close();
});
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cascet-team-gate-"));
  panel.served = signPolicy(makePolicy(panel.origin, admin, approver), admin);
  panel.status = { state: "active", frozen: false };
  panel.down = undefined;
  panel.approvals.clear();
  panel.claims.clear();
  panel.reports.length = 0;
});
// A gate left open retries a failed report upload on a timer (after 1 s, then 2 s, ...). The fake panel is
// shared, so that retry would reach it during a later test and be counted there. Each test stops its own
// gates here and waits for their uploads in flight.
afterEach(async () => {
  const mine = gates.splice(0);
  for (const g of mine) g.close();
  await Promise.allSettled(mine.map(g => g.flushReports()));
});

function gate(
  opts: { now?: () => Date; key?: TestKey; local?: Parameters<typeof createTeamGate>[0]["local"]; dir?: string; minVersion?: number; strict?: boolean } = {},
): TeamGate {
  const g = createTeamGate({
    url: panel.url,
    team: TEAM,
    pinnedKeys: [admin.publicKey],
    dir: opts.dir ?? dir,
    keyPath: (opts.key ?? agent).pemPath,
    keyAlgorithm: "ed25519",
    log: () => undefined,
    ...(opts.local ? { local: opts.local } : {}),
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.minVersion !== undefined ? { minVersion: opts.minVersion } : {}),
    ...(opts.strict ? { strict: true } : {}),
  });
  gates.push(g);
  return g;
}

const req = (amountRaw: string, overrides: Record<string, string> = {}) => ({
  network: NETWORK,
  payTo: SELLER,
  asset: ASSET,
  amountRaw,
  tool: "get_quote",
  gateway: "http://127.0.0.1:1/mcp",
  ...overrides,
});

function refused(decision: TeamGateDecision, pattern: RegExp): void {
  assert.equal(decision.ok, false, "expected a refusal");
  if (!decision.ok) {
    assert.match(decision.reason, pattern);
    assert.match(decision.reason, /nothing was paid/);
  }
}

const info = (nonce: string): PaymentInfo => ({ amountRaw: "0", payTo: SELLER, network: NETWORK, asset: ASSET, nonce, payer: "00" + "cc".repeat(32), validBefore: "1999999999" });

describe("acceptPolicy", () => {
  const origin = "https://panel.example";
  const opts = { pinnedKeys: [admin.publicKey], team: TEAM, origin, minVersion: 0, now: new Date() };

  it("accepts a policy signed by a pinned admin key", () => {
    const result = acceptPolicy(signPolicy(makePolicy(origin, admin, approver), admin), opts);
    assert.equal(result.ok, true);
  });

  it("refuses forged, tampered, older, expired, wrong-team, wrong-origin and unpinned-key policies", () => {
    const good = signPolicy(makePolicy(origin, admin, approver, { version: 3 }), admin);
    const cases: Array<[unknown, RegExp, Partial<typeof opts>?]> = [
      [signPolicy(makePolicy(origin, admin, approver), stranger), /neither pinned nor an admin/],
      [{ ...good, signerKey: admin.publicKey, signature: signPolicy(makePolicy(origin, admin, approver), stranger).signature }, /invalid policy signature/],
      [{ ...good, policy: { ...good.policy, maxPerCallRaw: { [ASSET]: "999999" } } }, /invalid policy signature/],
      [good, /older than version 4/, { minVersion: 4 }],
      [signPolicy(makePolicy(origin, admin, approver, { issuedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() }), admin), /expired/],
      [signPolicy(makePolicy(origin, admin, approver, { team: "other" }), admin), /another team/],
      [signPolicy(makePolicy("https://evil.example", admin, approver), admin), /another panel origin/],
      [signPolicy(makePolicy(origin, admin, approver, { expiresAt: new Date(Date.now() + 40 * 86_400_000).toISOString() }), admin), /30 days/],
      [{ policy: makePolicy(origin, admin, approver) }, /unsigned/],
    ];
    for (const [signed, pattern, extra] of cases) {
      const result = acceptPolicy(signed, { ...opts, ...extra });
      assert.equal(result.ok, false, String(pattern));
      if (!result.ok) assert.match(result.reason, pattern);
    }
  });

  it("accepts a next version signed by an admin of the accepted policy (chained), not by anyone else", () => {
    const second = testKey();
    const v1 = makePolicy(origin, admin, approver, { admins: [admin.publicKey, second.publicKey] });
    const v2 = signPolicy(makePolicy(origin, admin, approver, { version: 2 }), second);
    assert.equal(acceptPolicy(v2, opts).ok, false, "not pinned and no accepted policy");
    const chained = acceptPolicy(v2, { ...opts, current: v1 });
    assert.equal(chained.ok && chained.chained, true);
  });
});

describe("effectiveLimits", () => {
  it("is never looser than the local limits (property-style)", () => {
    const hex = (n: number) => n.toString(16).padStart(2, "0").repeat(32);
    const assets = [1, 2, 3, 4].map(hex);
    const payees = [5, 6, 7, 8].map(n => `00${hex(n)}`);
    const networks = ["casper:casper-test", "casper:casper"];
    const pick = <T>(items: T[]) => items.filter(() => Math.random() < 0.5);
    const amount = () => BigInt(1 + Math.floor(Math.random() * 10_000));
    for (let i = 0; i < 300; i++) {
      const local = {
        networks: pick(networks).length ? pick(networks) : [networks[0]!],
        ...(Math.random() < 0.8 ? { allowedPayTo: pick(payees) } : {}),
        ...(Math.random() < 0.8 ? { allowedAssets: pick(assets) } : {}),
        ...(Math.random() < 0.8 ? { maxPerCallRaw: amount() } : {}),
      };
      const teamAssets = pick(assets);
      const policy = makePolicy("https://p", admin, approver, {
        networks: pick(networks),
        allowedPayTo: pick(payees),
        allowedAssets: teamAssets,
        maxPerCallRaw: Object.fromEntries(pick(teamAssets).map(a => [a, amount().toString()])),
      });
      const limits = effectiveLimits(local, policy, agent.publicKey);
      for (const n of limits.networks) assert.ok(local.networks.includes(n) && policy.networks.includes(n));
      for (const p of limits.allowedPayTo) assert.ok((local.allowedPayTo ?? payees).includes(p) && policy.allowedPayTo.includes(p));
      for (const a of limits.allowedAssets) assert.ok((local.allowedAssets ?? assets).includes(a) && policy.allowedAssets.includes(a));
      for (const [a, cap] of Object.entries(limits.maxPerCallRaw)) {
        if (local.maxPerCallRaw !== undefined) assert.ok(cap <= local.maxPerCallRaw);
        assert.ok(cap <= BigInt(policy.maxPerCallRaw[a]!));
      }
    }
  });

  it("applies an agent's own day cap when it is lower", () => {
    const policy = makePolicy("https://p", admin, approver, { agents: { [agent.publicKey]: { maxPerDayRaw: { [ASSET]: "700" } } } });
    assert.equal(effectiveLimits({ networks: [NETWORK] }, policy, agent.publicKey).maxPerDayRaw[ASSET], 700n);
    assert.equal(effectiveLimits({ networks: [NETWORK] }, policy, stranger.publicKey).maxPerDayRaw[ASSET], 2500n);
  });
});

describe("TeamLedger", () => {
  it("keeps 0600 files in a 0700 dir and holds a day cap across instances", () => {
    const sub = join(dir, "ledger");
    const a = new TeamLedger(sub, "00" + "ab".repeat(32));
    const b = new TeamLedger(sub, "00" + "ab".repeat(32));
    assert.equal(a.reserve(NETWORK, ASSET, 600n, { day: 1000n }).ok, true);
    const second = b.reserve(NETWORK, ASSET, 600n, { day: 1000n });
    assert.equal(second.ok, false);
    const third = b.reserve(NETWORK, ASSET, 400n, { day: 1000n });
    assert.equal(third.ok, true);
    if (third.ok) third.release();
    assert.equal(a.totals(NETWORK, ASSET).day, 600n);
    assert.equal(statSync(a.path).mode & 0o777, 0o600);
    assert.equal(statSync(sub).mode & 0o777, 0o700);
  });
});

describe("createTeamGate", () => {
  it("allows a payment inside the team rules and writes its 0600 cache", async () => {
    const g = gate();
    const decision = await g.check(req("400"));
    assert.equal(decision.ok, true);
    if (decision.ok) decision.commit(info("01".repeat(32)));
    assert.equal(statSync(join(dir, `${TEAM}.json`)).mode & 0o777, 0o600);
    await g.flushReports();
    assert.equal(panel.reports.length, 1);
    const report = panel.reports[0]!;
    assert.deepEqual(Object.keys(report).sort(), ["amountRaw", "asset", "gateway", "network", "nonce", "payTo", "payer", "tool", "validBefore"]);
    assert.equal(report.tool, "get_quote");
    assert.equal(readFileSync(join(dir, `journal-${TEAM}.jsonl`), "utf8"), "", "the journal is emptied after upload");
  });

  it("refuses a payee, token or network outside the team lists, and above the per-call cap", async () => {
    const g = gate();
    refused(await g.check(req("100", { payTo: OTHER_SELLER })), /does not allow paying/);
    refused(await g.check(req("100", { asset: OTHER_ASSET })), /does not allow token/);
    refused(await g.check(req("100", { network: "casper:casper" })), /does not allow network/);
    refused(await g.check(req("1001")), /above the team per-call cap of 1000/);
  });

  it("keeps a stricter local per-call cap", async () => {
    const g = gate({ local: { networks: [NETWORK], allowedPayTo: [SELLER], allowedAssets: [ASSET], maxPerCallRaw: 300n } });
    refused(await g.check(req("400")), /per-call cap of 300/);
  });

  it("holds the day cap across two gates sharing a directory", async () => {
    const a = gate();
    const b = gate();
    for (const [g, n] of [[a, "1"], [b, "2"]] as const) {
      const d = await g.check(req("1000"));
      assert.equal(d.ok, true);
      if (d.ok) d.commit(info(n.repeat(64)));
    }
    refused(await a.check(req("1000")), /team day cap would be exceeded \(2000 of 2500/);
    refused(await b.check(req("1000")), /team day cap/);
    const fits = await b.check(req("500"));
    assert.equal(fits.ok, true);
    if (fits.ok) fits.release();
    const again = await a.check(req("500"));
    assert.equal(again.ok, true, "a released reservation is given back");
  });

  it("refuses with 'nothing was paid' when the status is stale, the agent revoked or the team frozen", async () => {
    let clock = Date.now();
    const g = gate({ now: () => new Date(clock) });
    assert.equal((await g.check(req("100"))).ok, true);
    panel.down = 503;
    clock += 1801_000;
    refused(await g.check(req("100")), /^team rules unavailable \(the team status is \d+ s old, above the 1800 s limit\)/);

    panel.down = undefined;
    panel.status = { state: "revoked", frozen: false };
    await g.refresh();
    refused(await g.check(req("100")), /^team rules unavailable \(this agent was revoked\); nothing was paid$/);

    panel.status = { state: "active", frozen: true };
    await g.refresh();
    refused(await g.check(req("100")), /^team rules unavailable \(the team is frozen\); nothing was paid$/);
  });

  it("CASCET_TEAM_MIN_VERSION blocks a rollback on a fresh install; strict mode accepts pinned signers only", async () => {
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 3 }), admin);
    await assert.rejects(gate({ minVersion: 4 }).refresh(), /older than version 4/);
    assert.equal((await gate({ minVersion: 3, dir: mkdtempSync(join(tmpdir(), "cascet-team-gate-")) }).check(req("100"))).ok, true);

    // v1 by the pinned admin lists a second admin; v2 is signed by that second admin.
    const second = testKey();
    const strictDir = mkdtempSync(join(tmpdir(), "cascet-team-gate-"));
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 1, admins: [admin.publicKey, second.publicKey] }), admin);
    const strict = gate({ strict: true, dir: strictDir });
    await strict.refresh();
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 2, admins: [admin.publicKey, second.publicKey] }), second);
    await assert.rejects(strict.refresh(), /neither pinned/);
  });

  it("refuses without a valid policy: forged, rolled back or expired", async () => {
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver), stranger);
    refused(await gate().check(req("100")), /^team rules unavailable \(no valid team policy\)/);

    dir = mkdtempSync(join(tmpdir(), "cascet-team-gate-"));
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 5 }), admin);
    const g = gate();
    assert.equal((await g.check(req("100"))).ok, true);
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 4, maxPerCallRaw: { [ASSET]: "999999" } }), admin);
    await assert.rejects(g.refresh(), /older than version 5/);
    assert.equal((await g.status()).policyVersion, 5);
    // A fresh gate on the same directory keeps the rollback guard.
    await assert.rejects(gate().refresh(), /older than version 5/);

    let clock = Date.now();
    const timed = gate({ now: () => new Date(clock), dir: mkdtempSync(join(tmpdir(), "cascet-team-gate-")) });
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { version: 6 }), admin);
    assert.equal((await timed.check(req("100"))).ok, true);
    clock += 8 * 86_400_000;
    panel.down = 503;
    refused(await timed.check(req("100")), /team policy expired/);
  });

  it("runs the deferred approval round trip; a single-use grant cannot pay twice", async () => {
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { approvalAboveRaw: { [ASSET]: "500" } }), admin);
    const g = gate();
    assert.equal((await g.check(req("400"))).ok, true, "below the threshold: no approval");
    const first = await g.check(req("800"));
    refused(first, /^needs team approval A-\d+; nothing was paid; call again after an approver grants it$/);
    const id = !first.ok ? /A-\d+/.exec(first.reason)![0] : "";
    refused(await g.check(req("800")), new RegExp(`needs team approval ${id};`));
    panel.grant(id, approver);
    const paid = await g.check(req("800"));
    assert.equal(paid.ok, true);
    if (paid.ok) paid.commit(info("0a".repeat(32)));
    const twice = await g.check(req("800"));
    refused(twice, /needs team approval A-\d+/);
    assert.ok(!twice.ok && !twice.reason.includes(`${id};`), "a new approval, not the used one");
  });

  it("refuses a claim the panel refuses, and a grant signed by the agent itself", async () => {
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { approvalAboveRaw: { [ASSET]: "500" } }), admin);
    const g = gate();
    const real = clientSignerFromPem(agent.pem);
    let signed = 0;
    const spy = { accountAddress: real.accountAddress, publicKey: real.publicKey, signEIP712: async (d: Uint8Array) => (signed++, real.signEIP712(d)) };
    const policy = new SpendPolicy({ allowedPayTo: [SELLER], allowedAssets: [ASSET], maxPerCallRaw: "5000", maxSessionRaw: "100000" });
    const client = createPaymentClient({ policy, signer: spy, gates: [g], log: () => undefined });
    const challenge: PaymentRequired = {
      x402Version: 2,
      resource: { url: "http://127.0.0.1/mcp", description: "paid tool", mimeType: "application/json" },
      accepts: [{ scheme: "exact", network: NETWORK, asset: ASSET, amount: "800", payTo: SELLER, maxTimeoutSeconds: 300, extra: { name: "T", version: "1" } }] as unknown as PaymentRequirements[],
    };
    let id = "";
    await assert.rejects(client.createPaymentPayload(challenge), (err: Error) => {
      id = /needs team approval (A-\d+)/.exec(err.message)![1]!;
      return true;
    });
    panel.grant(id, approver);
    panel.refuseClaims = true; // another bridge took the last use
    await assert.rejects(client.createPaymentPayload(challenge), /could not be claimed \(409 grant has no uses left\); nothing was paid/);
    panel.refuseClaims = false;
    assert.equal(signed, 0, "a refused claim produces no signature");
    assert.equal(policy.spentTotal(), 0n);
    assert.equal(new TeamLedger(dir, (await g.status()).accountHash).totals(NETWORK, ASSET).day, 0n, "the team ledger reservation was released");

    const second = await g.check(req("900"));
    const id2 = !second.ok ? /A-\d+/.exec(second.reason)![0] : "";
    panel.grant(id2, agent); // self-approval
    refused(await g.check(req("900")), /cannot be used: the grant is signed by a key that is not a team approver/);
  });

  it("makes no request and writes no file before it is used", () => {
    const before = panel.requests.length;
    const quiet = join(dir, "unused");
    gate({ dir: quiet });
    assert.equal(panel.requests.length, before);
    assert.equal(existsSync(quiet), false);
  });
});

/** A tiny x402 gateway: 402 without PAYMENT-SIGNATURE, 200 with it. */
async function startGateway(amount: () => string) {
  const hits: Array<{ signature?: string }> = [];
  const server = http.createServer((request, res) => {
    request.resume();
    request.on("end", () => {
      const signature = request.headers["payment-signature"] as string | undefined;
      hits.push(signature ? { signature } : {});
      if (signature) return res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      const paymentRequired = {
        x402Version: 2,
        resource: { url: "http://127.0.0.1/mcp", description: "paid tool", mimeType: "application/json" },
        accepts: [{ scheme: "exact", network: NETWORK, asset: ASSET, amount: amount(), payTo: SELLER, maxTimeoutSeconds: 300, extra: { name: "T", version: "1" } }],
      };
      res.writeHead(402, { "payment-required": Buffer.from(JSON.stringify(paymentRequired)).toString("base64") }).end("{}");
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    hits,
    close: () => new Promise<void>(resolve => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
  };
}

describe("payments with a team gate", () => {
  const challenge = (amount: string, payTo = SELLER): PaymentRequired => ({
    x402Version: 2,
    resource: { url: "http://127.0.0.1/mcp", description: "paid tool", mimeType: "application/json" },
    accepts: [{ scheme: "exact", network: NETWORK, asset: ASSET, amount, payTo, maxTimeoutSeconds: 300, extra: { name: "T", version: "1" } }] as unknown as PaymentRequirements[],
  });

  it("never reaches the signer when the team refuses, and gives back the local reservation", async () => {
    const real = clientSignerFromPem(agent.pem);
    let signed = 0;
    const spy = { accountAddress: real.accountAddress, publicKey: real.publicKey, signEIP712: async (d: Uint8Array) => (signed++, real.signEIP712(d)) };
    const policy = new SpendPolicy({ allowedPayTo: [SELLER, OTHER_SELLER], allowedAssets: [ASSET], maxPerCallRaw: "5000", maxSessionRaw: "100000" });
    const client = createPaymentClient({ policy, signer: spy, gates: [gate()], log: () => undefined });
    await assert.rejects(client.createPaymentPayload(challenge("100", OTHER_SELLER)), /does not allow paying .*nothing was paid/);
    await assert.rejects(client.createPaymentPayload(challenge("2000")), /above the team per-call cap/);
    assert.equal(signed, 0, "the signer was never called");
    assert.equal(policy.spentTotal(), 0n, "the local reservation was released");
    await client.createPaymentPayload(challenge("100"));
    assert.equal(signed, 1);
    assert.equal(policy.spentTotal(), 100n);
  });

  it("works end to end through createPayingFetch: approval, grant, claim, pay, report with tool and gateway", async () => {
    panel.served = signPolicy(makePolicy(panel.origin, admin, approver, { approvalAboveRaw: { [ASSET]: "500" } }), admin);
    const gw = await startGateway(() => "800");
    try {
      const paying = await createPayingFetch({
        privateKeyPath: agent.pemPath,
        allowedPayTo: [SELLER],
        allowedAssets: [ASSET],
        budget: { maxPerCallRaw: "1000", maxSessionRaw: "10000" },
        logger: () => undefined,
        gates: [gate()],
      });
      const call = () =>
        paying.fetch(gw.url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_quote", arguments: {} } }),
        });
      let id = "";
      await assert.rejects(call(), (err: Error) => {
        assert.ok(err instanceof PaymentRefusedError);
        assert.match(err.message, /^payment refused: needs team approval (A-\d+); nothing was paid/);
        id = /A-\d+/.exec(err.message)![0];
        return true;
      });
      assert.equal(paying.spentRaw(), "0");
      const approval = panel.approvals.get(id)!;
      assert.equal(approval.request.tool, "get_quote", "the tool reached the gate through the call context");
      assert.equal(approval.request.gateway, gw.url);
      panel.grant(id, approver);
      assert.equal((await call()).status, 200);
      assert.equal(paying.spentRaw(), "800");
      await assert.rejects(call(), /needs team approval/, "single use");
      assert.deepEqual(gw.hits.map(h => h.signature !== undefined), [false, false, true, false], "only the granted call carried a payment");
      await gates.at(-1)!.flushReports();
      // One report, and it names this gateway.
      const mine = panel.reports.filter(r => r.gateway === gw.url);
      assert.equal(mine.length, 1);
      assert.equal(mine[0]!.tool, "get_quote");
      assert.equal(mine[0]!.amountRaw, "800");
      assert.match(String(mine[0]!.nonce), /^[0-9a-f]{64}$/);
      assert.match(String(mine[0]!.payer), /^00[0-9a-f]{64}$/);
      assert.match(String(mine[0]!.validBefore), /^[0-9]+$/);
    } finally {
      await gw.close();
    }
  });

  it("without gates, makes no request to the panel and reports no team fields", async () => {
    const gw = await startGateway(() => "100");
    const before = panel.requests.length;
    try {
      const payments: PaymentInfo[] = [];
      const paying = await createPayingFetch({
        privateKeyPath: agent.pemPath,
        allowedPayTo: [SELLER],
        allowedAssets: [ASSET],
        budget: { maxPerCallRaw: "1000", maxSessionRaw: "10000" },
        logger: () => undefined,
        onPayment: p => payments.push(p),
      });
      assert.equal((await paying.fetch(gw.url, { method: "POST", body: "{}" })).status, 200);
      assert.equal(panel.requests.length, before);
      assert.deepEqual(Object.keys(payments[0]!).sort(), ["amountRaw", "asset", "network", "payTo"], "no team fields without gates");
    } finally {
      await gw.close();
    }
  });
});
