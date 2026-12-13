import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it, mock } from "node:test";
import { createPayingFetch, payToClaimText, signCasperText } from "@cascet/client";
import {
  fakeSettledReceipt,
  signIn,
  tempCloud,
  TEST_MAINNET_PRICES,
  TEST_REVENUE,
  TEST_WCSPR,
  throwawayKey,
  type TempCloud,
  type ThrowawayKey,
} from "../testing.js";
import { DEV_QUOTE, startDevUpstream, type DevUpstream } from "./dev-upstream.js";
import { hostedOf, module as hostedModule } from "./index.js";

/** The gateway's fake facilitator, imported by path (not part of @cascet/gateway's exports). */
interface FakeFacilitator {
  url: string;
  count(op: "supported" | "verify" | "settle"): number;
  close(): Promise<void>;
}
const FAKE_FACILITATOR = "../../../gateway/src/testing/fake-facilitator.js";

const SECRET = `test-secret-${randomBytes(12).toString("hex")}`;
const logs: string[] = [];
const kekDir = mkdtempSync(join(tmpdir(), "cascet-hosted-kek-"));
let facilitator: FakeFacilitator;
let upstream: DevUpstream;
const kekPath = join(kekDir, "kek");

before(async () => {
  for (const level of ["log", "warn", "error", "info"] as const) {
    mock.method(console, level, (...args: unknown[]) => void logs.push(args.map(String).join(" ")));
  }
  writeFileSync(kekPath, randomBytes(32), { mode: 0o600 });
  const { startFakeFacilitator } = (await import(FAKE_FACILITATOR)) as { startFakeFacilitator(): Promise<FakeFacilitator> };
  facilitator = await startFakeFacilitator();
  upstream = await startDevUpstream();
});

after(async () => {
  await upstream.close();
  await facilitator.close();
  rmSync(kekDir, { recursive: true, force: true });
  mock.restoreAll();
});

interface Answer {
  status: number;
  headers: Headers;
  body: Record<string, any>;
}

async function call(url: string, method: string, opts: { token?: string; body?: unknown; f?: (u: string, i: RequestInit) => Promise<Response> } = {}): Promise<Answer> {
  const headers: Record<string, string> = { accept: "application/json, text/event-stream" };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const res = await (opts.f ?? fetch)(url, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  const text = await res.text();
  let body: Record<string, any> = {};
  try {
    body = JSON.parse(text) as Record<string, any>;
  } catch {
    body = { text };
  }
  return { status: res.status, headers: res.headers, body };
}

function startHostedCloud(clock: { offsetMs: number }, extra: Record<string, unknown> = {}, env: Record<string, string> = {}): Promise<TempCloud> {
  return tempCloud(
    { hosted: { enabled: true, allowLoopbackUpstream: true, blockedIps: ["203.0.113.250"] }, facilitator: { url: facilitator.url }, ...extra },
    { env: { CASCET_CLOUD_DEV: "on", CASCET_CLOUD_KEK_FILE: kekPath, ...env }, now: () => new Date(Date.now() + clock.offsetMs) },
  );
}

/** create → probe → price → secret + header → approve → pilot grant → activate. */
function pilot(cloud: TempCloud, seller: ThrowawayKey, ref: string, days = 30): void {
  cloud.ctx.ledger.grantPeriod({
    accountId: cloud.ctx.ledger.accountForKey(seller.publicKey),
    product: "hosted_gateway",
    source: "pilot",
    until: new Date(cloud.ctx.now().getTime() + days * 86_400_000).toISOString(),
    ref,
  });
}

async function readyGateway(cloud: TempCloud, seller: ThrowawayKey, slug: string): Promise<{ id: string; token: string; activation: Answer }> {
  const token = await signIn(cloud, seller);
  const body = { slug, name: "Dev quotes", upstreamUrl: upstream.url, payTo: seller.accountHash };
  // Without a plan (pilot or paid) nothing can be created: no free outbound requests from this server.
  const noPlan = await call(`${cloud.url}/v1/gateways`, "POST", { token, body });
  assert.equal(noPlan.status, 403, JSON.stringify(noPlan.body));
  assert.equal(noPlan.body.error?.code, "no_plan");
  pilot(cloud, seller, `pilot:${slug}`);
  const created = await call(`${cloud.url}/v1/gateways`, "POST", { token, body });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = String(created.body.id);
  assert.equal(created.body.status, "draft");

  const probe = await call(`${cloud.url}/v1/gateways/${id}/probe`, "POST", { token, body: {} });
  assert.equal(probe.status, 200, JSON.stringify(probe.body));
  assert.deepEqual((probe.body.tools as Array<{ name: string }>).map(t => t.name).sort(), ["ping", "quote"]);

  const priced = await call(`${cloud.url}/v1/gateways/${id}/tools`, "PUT", { token, body: { tools: { quote: { price: "$0.01" } }, freeTools: ["ping"] } });
  assert.equal(priced.status, 200, JSON.stringify(priced.body));

  const secret = await call(`${cloud.url}/v1/gateways/${id}/secrets/UPSTREAM_AUTH`, "PUT", { token, body: { value: SECRET } });
  assert.equal(secret.status, 200, JSON.stringify(secret.body));
  assert.ok(!JSON.stringify(secret.body).includes(SECRET));
  const headers = await call(`${cloud.url}/v1/gateways/${id}/headers`, "PUT", { token, body: { "X-Upstream-Auth": "Bearer ${UPSTREAM_AUTH}" } });
  assert.equal(headers.status, 200, JSON.stringify(headers.body));

  const early = await call(`${cloud.url}/v1/gateways/${id}/activate`, "POST", { token, body: {} });
  assert.equal(early.status, 409, "not approved yet");
  const adminToken = await signIn(cloud, cloud.adminKey);
  const approved = await call(`${cloud.url}/v1/admin/gateways/${id}/approve`, "POST", { token: adminToken, body: {} });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  const sellerCantApprove = await call(`${cloud.url}/v1/admin/gateways/${id}/approve`, "POST", { token, body: {} });
  assert.equal(sellerCantApprove.status, 403);

  const activation = await call(`${cloud.url}/v1/gateways/${id}/activate`, "POST", { token, body: {} });
  assert.equal(activation.status, 200, JSON.stringify(activation.body));
  return { id, token, activation };
}

async function payingFetch(buyer: ThrowawayKey, payTo: string) {
  const pf = await createPayingFetch({
    privateKeyPath: buyer.pemPath,
    networks: ["casper:casper-test"],
    allowedPayTo: [payTo],
    allowedAssets: [TEST_WCSPR],
    budget: { maxPerCallRaw: "100000000000", maxSessionRaw: "1000000000000" },
    logger: () => undefined,
  });
  return (u: string, i: RequestInit) => pf.fetch(u, i) as Promise<Response>;
}

const usageRows = (cloud: TempCloud, id: string) =>
  cloud.ctx.db.sql.prepare("SELECT status, fee_nano, tx_hash FROM usage_events WHERE gateway_id = ?").all(id) as Array<{
    status: string;
    fee_nano: number | bigint;
    tx_hash: string | null;
  }>;

describe("hosted gateways end to end (offline)", () => {
  it("402 names /g/<slug>; a paid call settles one usage row with fee 0; a lapse answers 503 without PAYMENT-REQUIRED; ping stays free", async () => {
    const clock = { offsetMs: 0 };
    const cloud = await startHostedCloud(clock);
    try {
      const seller = throwawayKey();
      const buyer = throwawayKey();
      const { id, activation } = await readyGateway(cloud, seller, "dev-quotes");
      const connect = activation.body.connect as { command: string; mcpUrl: string };
      assert.equal(connect.mcpUrl, `${cloud.url}/g/dev-quotes/mcp`);
      assert.match(connect.command, new RegExp(`CASCET_ALLOWED_PAYTO=${seller.accountHash}`));
      assert.match(connect.command, new RegExp(`CASCET_ALLOWED_ASSETS=${TEST_WCSPR}`));

      const toolUrl = `${cloud.url}/g/dev-quotes/tools/quote`;
      const unpaid = await call(toolUrl, "POST", { body: {} });
      assert.equal(unpaid.status, 402);
      const required = JSON.parse(Buffer.from(unpaid.headers.get("payment-required")!, "base64").toString("utf8")) as {
        resource: { url: string };
        accepts: Array<{ payTo: string; asset: string }>;
      };
      assert.ok(required.resource.url.includes("/g/dev-quotes"), required.resource.url);
      assert.ok(required.accepts.some(a => a.asset.includes(TEST_WCSPR)));

      const paid = await call(toolUrl, "POST", { body: {}, f: await payingFetch(buyer, seller.accountHash) });
      assert.equal(paid.status, 200, JSON.stringify(paid.body));
      assert.ok(JSON.stringify(paid.body).includes(DEV_QUOTE.source));
      assert.equal(upstream.lastHeader("x-upstream-auth"), `Bearer ${SECRET}`);
      const rows = usageRows(cloud, id);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.status, "settled");
      assert.equal(Number(rows[0]!.fee_nano), 0);
      assert.ok(rows[0]!.tx_hash);

      const free = await call(`${cloud.url}/g/dev-quotes/tools/ping`, "POST", { body: {} });
      assert.equal(free.status, 200);

      // Only the listed paths are proxied; an unknown slug is 404.
      assert.equal((await call(`${cloud.url}/g/dev-quotes/receipts`, "GET")).status, 404);
      assert.equal((await call(`${cloud.url}/g/no-such-gw/mcp`, "POST", { body: {} })).status, 404);

      const shown = await call(`${cloud.url}/v1/gateways/${id}`, "GET", { token: await signIn(cloud, seller) });
      assert.equal(shown.status, 200);
      assert.ok(!JSON.stringify(shown.body).includes(SECRET));
      const usage = await call(`${cloud.url}/v1/gateways/${id}/usage`, "GET", { token: await signIn(cloud, seller) });
      assert.equal(usage.body.totals.settledCalls, 1);
      assert.equal(usage.body.totals.feeUsd, "$0.00");

      // The plan lapses (grace over, paused): paid calls get 503 and no 402; free tools still work.
      clock.offsetMs = 40 * 86_400_000;
      const verifies = facilitator.count("verify");
      const lapsed = await call(toolUrl, "POST", { body: {} });
      assert.equal(lapsed.status, 503, JSON.stringify(lapsed.body));
      assert.equal(lapsed.headers.get("payment-required"), null);
      assert.equal(lapsed.body.error?.code, -32003);
      assert.match(String(lapsed.body.error?.message), /Nothing was charged/);
      assert.equal(facilitator.count("verify"), verifies);
      assert.equal((await call(`${cloud.url}/g/dev-quotes/tools/ping`, "POST", { body: {} })).status, 200);

      // The seller pauses the gateway: every call is refused with 503, still no 402.
      const token = await signIn(cloud, seller);
      assert.equal((await call(`${cloud.url}/v1/gateways/${id}/pause`, "POST", { token, body: {} })).status, 200);
      clock.offsetMs += 31_000;
      const pausedPing = await call(`${cloud.url}/g/dev-quotes/tools/ping`, "POST", { body: {} });
      assert.equal(pausedPing.status, 503);
      const pausedQuote = await call(toolUrl, "POST", { body: {} });
      assert.equal(pausedQuote.status, 503);
      assert.equal(pausedQuote.headers.get("payment-required"), null);
      assert.equal(facilitator.count("verify"), verifies);

      // Delete: the tenant stops, the secrets are shredded, the slug is gone.
      assert.equal((await call(`${cloud.url}/v1/gateways/${id}`, "DELETE", { token })).status, 200);
      assert.equal((await call(`${cloud.url}/g/dev-quotes/mcp`, "POST", { body: {} })).status, 404);
      const left = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM gateway_secrets WHERE gateway_id = ?").get(id) as { n: number };
      assert.equal(Number(left.n), 0);
    } finally {
      await cloud.close();
    }
  });

  it("with all four usage-fee locks on, the seller's credit is debited exactly once per settled receipt", async () => {
    const clock = { offsetMs: 0 };
    const cloud = await startHostedCloud(
      clock,
      { usageFee: { enabled: true, perCallNanoUsd: "1000000", legalMemoRef: "legal-memo-test" } },
      { CASCET_CLOUD_USAGE_FEE: "on" },
    );
    try {
      assert.equal(cloud.ctx.flags.usageFeeLive, true);
      const seller = throwawayKey();
      const buyer = throwawayKey();
      cloud.ctx.ledger.recordPayment({
        receipt: fakeSettledReceipt({ tool: "credit_small", payer: seller.accountHash, priceUsd: "$0.05" }),
        sku: "credit_small",
      });
      const { id } = await readyGateway(cloud, seller, "fee-quotes");
      const accountId = cloud.ctx.ledger.accountForKey(seller.publicKey);
      assert.equal(cloud.ctx.ledger.creditBalanceNano(accountId), 50_000_000n);
      const paid = await call(`${cloud.url}/g/fee-quotes/tools/quote`, "POST", { body: {}, f: await payingFetch(buyer, seller.accountHash) });
      assert.equal(paid.status, 200, JSON.stringify(paid.body));
      assert.equal(cloud.ctx.ledger.creditBalanceNano(accountId), 49_000_000n);
      // A restart replays the receipts file: still one fee.
      await hostedOf(cloud.ctx).tenants.reload(id);
      assert.equal(cloud.ctx.ledger.creditBalanceNano(accountId), 49_000_000n);
      const rows = usageRows(cloud, id);
      assert.equal(rows.length, 1);
      assert.equal(Number(rows[0]!.fee_nano), 1_000_000);
      assert.equal(cloud.ctx.ledger.verifyChain().ok, true);
    } finally {
      await cloud.close();
    }
  });

  it("payTo: your own account or a signed claim; a draft reserves nothing; one live gateway per payTo; never the revenue account", async () => {
    const cloud = await startHostedCloud({ offsetMs: 0 });
    try {
      const a = throwawayKey();
      const b = throwawayKey();
      const c = throwawayKey();
      pilot(cloud, a, "pilot:a");
      pilot(cloud, b, "pilot:b");
      const tokenA = await signIn(cloud, a);
      const tokenB = await signIn(cloud, b);
      const body = (slug: string, payTo: string) => ({ slug, name: "x", upstreamUrl: upstream.url, payTo });
      const first = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenA, body: body("first-gw", a.accountHash) });
      assert.equal(first.status, 201);
      // B cannot name A's account (squatting): it is not B's, and B has no claim signed by A.
      const squat = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenB, body: body("second-gw", a.accountHash) });
      assert.equal(squat.status, 403);
      assert.equal(squat.body.error?.code, "payto_not_yours");
      // With a claim signed by C's key, B may host a gateway that pays C.
      const ch = (await call(`${cloud.url}/v1/auth/challenge`, "POST", { body: { publicKey: c.publicKey } })).body;
      const me = (await call(`${cloud.url}/v1/me`, "GET", { token: tokenB })).body;
      const claim = payToClaimText({ origin: cloud.config.publicOrigin, network: cloud.config.network, payTo: c.accountHash, accountId: me.accountId, nonce: ch.nonce });
      const proof = { publicKey: c.publicKey, nonce: ch.nonce, signature: signCasperText(c.pem, c.algorithm, claim) };
      const claimed = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenB, body: { ...body("claimed-gw", c.accountHash), payToProof: proof } });
      assert.equal(claimed.status, 201, JSON.stringify(claimed.body));
      const replayed = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenB, body: { ...body("claimed-gw2", c.accountHash), payToProof: proof } });
      assert.equal(replayed.status, 403, "a claim's challenge is single use");
      // Two drafts may name the same payTo; only one of them can be approved.
      const again = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenA, body: body("again-gw", a.accountHash) });
      assert.equal(again.status, 201);
      const adminToken = await signIn(cloud, cloud.adminKey);
      assert.equal((await call(`${cloud.url}/v1/admin/gateways/${first.body.id}/approve`, "POST", { token: adminToken, body: {} })).status, 200);
      const dup = await call(`${cloud.url}/v1/admin/gateways/${again.body.id}/approve`, "POST", { token: adminToken, body: {} });
      assert.equal(dup.status, 409);
      assert.equal(dup.body.error?.code, "payto_taken");
      const revenue = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenB, body: body("third-gw", TEST_REVENUE) });
      assert.equal(revenue.status, 409);
      const ssrf = await call(`${cloud.url}/v1/gateways`, "POST", {
        token: tokenB,
        body: { ...body("fourth-gw", b.accountHash), upstreamUrl: "https://169.254.169.254/mcp" },
      });
      assert.equal(ssrf.status, 400);
      const extra = await call(`${cloud.url}/v1/gateways`, "POST", { token: tokenB, body: { ...body("fifth-gw", b.accountHash), facilitator: { url: "https://x.example" } } });
      assert.equal(extra.status, 400);
    } finally {
      await cloud.close();
    }
  });

  it("refuses hosted gateways on mainnet", async () => {
    const cloud = await tempCloud(
      { network: "casper:casper", billing: { mainnet: true }, catalog: { prices: TEST_MAINNET_PRICES } },
      { env: { CASCET_CLOUD_MAINNET: "on" }, modules: [hostedModule] },
    );
    try {
      const token = await signIn(cloud, throwawayKey());
      const res = await call(`${cloud.url}/v1/gateways`, "POST", { token, body: { slug: "main-gw", name: "x", upstreamUrl: "https://mcp.example.com/mcp", payTo: `00${"ee".repeat(32)}` } });
      assert.equal(res.status, 403);
      assert.equal(res.body.error?.code, "mainnet_refused");
      assert.equal((await call(`${cloud.url}/g/main-gw/mcp`, "POST", { body: {} })).status, 403);
    } finally {
      await cloud.close();
    }
  });

  it("probes are capped per account, and the upstream's own error text is never echoed", async () => {
    const cloud = await startHostedCloud({ offsetMs: 0 });
    try {
      const seller = throwawayKey();
      pilot(cloud, seller, "pilot:probe");
      const token = await signIn(cloud, seller);
      const created = await call(`${cloud.url}/v1/gateways`, "POST", {
        token,
        body: { slug: "probe-gw", name: "x", upstreamUrl: `${upstream.url.replace(/\/mcp$/, "")}/no-such-path`, payTo: seller.accountHash },
      });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const probe = () => call(`${cloud.url}/v1/gateways/${created.body.id}/probe`, "POST", { token, body: {} });
      const failed = await probe();
      assert.equal(failed.status, 502);
      assert.match(String(failed.body.error?.message), /: (http_status \d{3}|not_mcp|timeout|unreachable)$/);
      assert.equal((await probe()).status, 502);
      assert.equal((await probe()).status, 429, "two probes per minute per account");
    } finally {
      await cloud.close();
    }
  });

  it("tenant admission: no_credit, daily_cap, rate_stale, and paid calls allowed in grace", async () => {
    const clock = { offsetMs: 0 };
    const cloud = await startHostedCloud(
      clock,
      { usageFee: { enabled: true, perCallNanoUsd: "1000000", legalMemoRef: "legal-memo-test" } },
      { CASCET_CLOUD_USAGE_FEE: "on" },
    );
    try {
      const seller = throwawayKey();
      const accountId = cloud.ctx.ledger.accountForKey(seller.publicKey);
      const at = cloud.ctx.now().toISOString();
      cloud.ctx.db.sql
        .prepare(
          `INSERT INTO gateways(id, account_id, slug, name, network, upstream_url, pay_to, status, created_at, updated_at)
           VALUES ('gw_00000000000000a1', ?, 'adm-gw', 'x', 'casper:casper-test', 'https://mcp.example.com/mcp', ?, 'active', ?, ?)`,
        )
        .run(accountId, seller.accountHash, at, at);
      const tenants = hostedOf(cloud.ctx).tenants;
      const admit = () => {
        tenants.invalidate("gw_00000000000000a1");
        return tenants.admission("gw_00000000000000a1")({ tool: "quote", kind: "paid" });
      };
      pilot(cloud, seller, "pilot:adm", 10);
      // The fee is on and the seller has no credit.
      assert.deepEqual(pick(admit()), { ok: false, httpStatus: 503, status: "no_credit" });
      cloud.ctx.ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: "credit_small", payer: seller.accountHash, priceUsd: "$0.05" }), sku: "credit_small" });
      assert.equal(admit().ok, true);
      // The daily cap counts settled calls of today.
      const insert = cloud.ctx.db.sql.prepare(
        `INSERT INTO usage_events(receipt_id, gateway_id, tool, status, payer, amount_raw, asset, price_usd, usd_nano, created_at, updated_at)
         VALUES (?, 'gw_00000000000000a1', 'quote', 'settled', 'p', '1', 'a', '$0.01', 10000000, ?, ?)`,
      );
      const now = cloud.ctx.now().toISOString();
      for (let i = 0; i < cloud.config.hosted.maxPaidCallsPerDay; i++) insert.run(`r-${i}`, now, now);
      assert.deepEqual(pick(admit()), { ok: false, httpStatus: 429, status: "daily_cap" });
      cloud.ctx.db.sql.prepare("DELETE FROM usage_events").run();
      // A stale WCSPR/USD rate stops paid calls (never a stale price).
      const rate = cloud.ctx.config.assets.wcspr;
      const setAt = rate.rateSetAt;
      rate.rateSetAt = new Date(Date.now() - (rate.rateMaxAgeHours + 1) * 3_600_000).toISOString();
      assert.deepEqual(pick(admit()), { ok: false, httpStatus: 503, status: "rate_stale" });
      rate.rateSetAt = setAt;
      // The pilot ended 2 days ago: grace, paid calls still allowed.
      clock.offsetMs = 12 * 86_400_000;
      rate.rateSetAt = new Date(Date.now() + clock.offsetMs).toISOString();
      assert.equal(cloud.ctx.ledger.entitlementState(accountId, "hosted_gateway", cloud.ctx.now()).state, "grace");
      assert.equal(admit().ok, true);
      rate.rateSetAt = setAt;
    } finally {
      await cloud.close();
    }
  });

  it("the test secret never appears in any log line", () => {
    assert.ok(logs.length > 0, "logs were captured");
    assert.equal(logs.filter(line => line.includes(SECRET)).length, 0);
  });
});

function pick(d: { ok: boolean; httpStatus?: number; status?: string }): Record<string, unknown> {
  return d.ok ? { ok: true } : { ok: false, httpStatus: d.httpStatus, status: d.status };
}
