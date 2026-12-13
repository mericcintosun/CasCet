import assert from "node:assert/strict";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { after, before, describe, it, mock } from "node:test";
import { createPayingFetch } from "@cascet/client";
import { SKUS } from "../catalog.js";
import { fakeSettledReceipt, signIn, tempCloud, TEST_REVENUE, TEST_WCSPR, throwawayKey, type TempCloud, type ThrowawayKey } from "../testing.js";
import { billingAdmission, billingGatewayConfig, billingReceiptHandler, billingReceiptsPath, replayBillingReceipts } from "./gateway.js";
import { createBillingModule, plansView, unrecordedReceipts } from "./index.js";
import { fakeFacilitator, type FakeFacilitator } from "./testing.js";

const DAY = 86_400_000;
const OPEN = { billing: { salesOpen: true, requireSession: true, mainnet: false } };

function quiet(): () => void {
  const spies = [mock.method(console, "log", () => {}), mock.method(console, "warn", () => {}), mock.method(console, "error", () => {})];
  return () => spies.forEach(spy => spy.mock.restore());
}

async function startBilling(overrides: Record<string, unknown> = {}): Promise<{ cloud: TempCloud; facilitator: FakeFacilitator }> {
  const facilitator = fakeFacilitator();
  const cloud = await tempCloud({ ...OPEN, ...overrides }, { modules: [createBillingModule({ facilitatorFetch: facilitator.fetch })] });
  return { cloud, facilitator };
}

async function buy(cloud: TempCloud, key: ThrowawayKey, token: string, sku: string): Promise<Response> {
  const paying = await createPayingFetch({
    privateKeyPath: key.pemPath,
    keyAlgorithm: key.algorithm,
    networks: ["casper:casper-test"],
    allowedPayTo: [TEST_REVENUE],
    allowedAssets: [TEST_WCSPR],
    budget: { maxPerCallRaw: "5850000000", maxSessionRaw: "5850000000" },
    timeoutMs: 20_000,
    logger: () => {},
  });
  return paying.fetch(`${cloud.url}/pay/tools/${sku}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
    body: "{}",
  });
}

async function account(cloud: TempCloud, token: string): Promise<any> {
  const res = await fetch(`${cloud.url}/v1/account`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.status, 200);
  return res.json();
}

function ledgerCount(cloud: TempCloud): number {
  return Number((cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM ledger_entries").get() as { n: number }).n);
}

describe("billing: buying through CasCet's own x402 paywall", () => {
  let cloud: TempCloud;
  let facilitator: FakeFacilitator;
  let restore: () => void;
  before(async () => {
    restore = quiet();
    ({ cloud, facilitator } = await startBilling());
  });
  after(async () => {
    await cloud.close();
    restore();
  });

  it("hosted_gateway_month: active for ~30 days with the tx hash, ~60 days after a second purchase", async () => {
    const key = throwawayKey();
    const token = await signIn(cloud, key);
    const t0 = Date.now();
    const res = await buy(cloud, key, token, "hosted_gateway_month");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { result: { content: Array<{ text: string }>; _meta: { cascet: { txHash: string } } } };
    const out = JSON.parse(body.result.content[0]!.text) as { sku: string; txHash: string; effects: Array<{ kind: string; endsAt: string }> };
    assert.equal(out.sku, "hosted_gateway_month");
    assert.equal(out.txHash, facilitator.lastTx);
    assert.equal(body.result._meta.cascet.txHash, facilitator.lastTx);

    let acc = await account(cloud, token);
    assert.equal(acc.entitlements.hosted_gateway.state, "active");
    const end1 = Date.parse(acc.entitlements.hosted_gateway.endsAt);
    assert.ok(Math.abs(end1 - (t0 + 30 * DAY)) < 60_000, "ends ~30 days from now");
    assert.equal(acc.payments[0].txHash, facilitator.lastTx);

    assert.equal((await buy(cloud, key, token, "hosted_gateway_month")).status, 200);
    acc = await account(cloud, token);
    assert.ok(Math.abs(Date.parse(acc.entitlements.hosted_gateway.endsAt) - (t0 + 60 * DAY)) < 60_000, "ends ~60 days from now");
    assert.equal(acc.payments.length, 2);
    assert.equal(acc.entitlements.team.state, "none");
  });

  it("credit_small credits $0.01", async () => {
    const key = throwawayKey("secp256k1");
    const token = await signIn(cloud, key);
    assert.equal((await buy(cloud, key, token, "credit_small")).status, 200);
    const acc = await account(cloud, token);
    assert.equal(acc.credit.usd, "$0.01");
    assert.equal(acc.credit.nano, "10000000");
  });

  it("setup_quickstart creates an order awaiting intake", async () => {
    const key = throwawayKey();
    const token = await signIn(cloud, key);
    assert.equal((await buy(cloud, key, token, "setup_quickstart")).status, 200);
    const acc = await account(cloud, token);
    assert.equal(acc.orders.length, 1);
    assert.equal(acc.orders[0].status, "awaiting_intake");
    assert.equal(acc.orders[0].hoursTotal, 8);
  });

  it("a settle failure grants nothing and writes no ledger row", async () => {
    const key = throwawayKey();
    const token = await signIn(cloud, key);
    const before = ledgerCount(cloud);
    facilitator.settleMode = "fail";
    try {
      const res = await buy(cloud, key, token, "team_month");
      assert.equal(res.status, 402);
    } finally {
      facilitator.settleMode = "ok";
    }
    assert.equal(ledgerCount(cloud), before);
    const acc = await account(cloud, token);
    assert.equal(acc.entitlements.team.state, "none");
    assert.equal(acc.payments.length, 0);
  });

  it("needs a session for /pay, /v1/plans and /v1/account", async () => {
    assert.equal((await fetch(`${cloud.url}/pay/tools/team_month`, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${cloud.url}/v1/plans`)).status, 401);
    assert.equal((await fetch(`${cloud.url}/v1/account`)).status, 401);
  });

  it("GET /v1/plans lists every SKU without the placeholder list price", async () => {
    const token = await signIn(cloud, throwawayKey());
    const res = await fetch(`${cloud.url}/v1/plans`, { headers: { authorization: `Bearer ${token}` } });
    const text = await res.text();
    assert.equal(res.status, 200);
    assert.ok(!/PLACEHOLDER|listUsd|\$49|\$1,900/.test(text), text);
    const plans = JSON.parse(text) as { payTo: string; plans: Array<{ sku: string; amountsRaw: { wcspr: string }; purchaseUrl: string }> };
    assert.deepEqual(plans.plans.map(p => p.sku), [...SKUS]);
    assert.equal(plans.payTo, TEST_REVENUE);
    assert.equal(plans.plans[0]!.amountsRaw.wcspr, "5850000000");
    assert.equal(plans.plans[0]!.purchaseUrl, `${cloud.url}/pay/tools/hosted_gateway_month`);
  });

  it("a duplicate receipt is recorded once", () => {
    const handle = billingReceiptHandler(cloud.ctx);
    const receipt = fakeSettledReceipt({ tool: "credit_small" });
    handle(receipt);
    handle(receipt);
    const n = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM payments WHERE payment_id = ?").get(receipt.id) as { n: number };
    assert.equal(Number(n.n), 1);
    const accountId = cloud.ctx.ledger.accountForPayer(receipt.payer);
    assert.equal(cloud.ctx.ledger.creditBalanceNano(accountId), 10_000_000n);
  });

  it("replaying the receipts log grants a settled receipt once", () => {
    const receipt = fakeSettledReceipt({ tool: "team_month" });
    const path = billingReceiptsPath(cloud.ctx);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(receipt)}\n`);
    replayBillingReceipts(cloud.ctx);
    replayBillingReceipts(cloud.ctx);
    const recorded = cloud.ctx.ledger.paymentById(receipt.id);
    assert.equal(recorded?.effects[0]?.kind, "subscription");
    const n = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM entitlements WHERE ref = ?").get(receipt.id) as { n: number };
    assert.equal(Number(n.n), 1);
  });

  it("a receipt seen first as unknown, then settled, is granted once (also after a replay)", () => {
    const handle = billingReceiptHandler(cloud.ctx);
    const settled = fakeSettledReceipt({ tool: "credit_small" });
    handle({ ...settled, status: "unknown", txHash: undefined });
    assert.equal(cloud.ctx.ledger.paymentById(settled.id), undefined);
    handle(settled);
    const path = billingReceiptsPath(cloud.ctx);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(settled)}\n`);
    replayBillingReceipts(cloud.ctx);
    const payments = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM payments WHERE payment_id = ?").get(settled.id) as { n: number };
    const entries = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM ledger_entries WHERE kind = 'payment' AND ref = ?").get(settled.id) as { n: number };
    assert.equal(Number(payments.n), 1);
    assert.equal(Number(entries.n), 1);
    assert.deepEqual(unrecordedReceipts(cloud.ctx), []);
  });

  it("lists settled receipts that have no payment row yet", () => {
    const lost = fakeSettledReceipt({ tool: "team_month" });
    appendFileSync(billingReceiptsPath(cloud.ctx), `${JSON.stringify(lost)}\n`);
    assert.deepEqual(
      unrecordedReceipts(cloud.ctx).map(r => r.id),
      [lost.id],
    );
    replayBillingReceipts(cloud.ctx);
    assert.deepEqual(unrecordedReceipts(cloud.ctx), []);
  });

  it("the placeholder list price is shown to admins only, and the rate to everyone", () => {
    const shown = { ...cloud.config, catalog: { ...cloud.config.catalog, showPrices: true } };
    const forCustomer = JSON.stringify(plansView({ config: shown }, { admin: false }));
    assert.ok(!forCustomer.includes("PLACEHOLDER"), forCustomer);
    assert.match(forCustomer, /"tokensPerUsd":"585"/);
    assert.match(JSON.stringify(plansView({ config: shown }, { admin: true })), /PLACEHOLDER \$49/);
  });

  it("mainnet without both locks refuses every paid SKU", () => {
    const cfg = { ...cloud.config, network: "casper:casper" as const };
    const refusedMainnet = billingAdmission({ config: cfg, flags: { ...cloud.ctx.flags, mainnetBilling: false }, now: () => new Date() }, "paid");
    assert.equal(refusedMainnet.ok, false);
    assert.equal(refusedMainnet.ok === false && refusedMainnet.status, "mainnet_locked");
    assert.equal(billingAdmission({ config: cfg, flags: cloud.ctx.flags, now: () => new Date() }, "free").ok, true);
  });

  it("an unsettled receipt or a receipt for another payTo grants nothing", () => {
    const handle = billingReceiptHandler(cloud.ctx);
    const unknown = fakeSettledReceipt({ status: "unknown", txHash: undefined });
    const other = fakeSettledReceipt({ payTo: `00${"bb".repeat(32)}` });
    handle(unknown);
    handle(other);
    assert.equal(cloud.ctx.ledger.paymentById(unknown.id), undefined);
    assert.equal(cloud.ctx.ledger.paymentById(other.id), undefined);
  });

  it("every SKU settles before its tool runs", () => {
    const { config } = billingGatewayConfig(cloud.config);
    assert.deepEqual(Object.keys(config.pricing.tools).sort(), [...SKUS].sort());
    for (const sku of SKUS) assert.equal(config.pricing.tools[sku]?.settleBeforeExecute, true, sku);
    assert.equal(config.payTo, TEST_REVENUE);
    assert.equal(config.receipts.expose, "off");
    assert.deepEqual(config.pricing.freeTools, ["catalog"]);
    assert.deepEqual(
      config.assets.map(a => a.packageHash),
      [TEST_WCSPR],
    );
  });
});

describe("billing admission", () => {
  async function refused(overrides: Record<string, unknown>, status: string): Promise<void> {
    const restore = quiet();
    const { cloud, facilitator } = await startBilling(overrides);
    try {
      const token = await signIn(cloud, throwawayKey());
      const res = await fetch(`${cloud.url}/pay/tools/hosted_gateway_month`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}",
      });
      assert.equal(res.status, 503);
      assert.equal(res.headers.get("payment-required"), null);
      const body = (await res.json()) as { error: { data: { status: string } } };
      assert.equal(body.error.data.status, status);
      assert.equal(facilitator.count("verify"), 0);
      // The free catalog tool still answers.
      const free = await fetch(`${cloud.url}/pay/tools/catalog`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}",
      });
      assert.equal(free.status, 200);
    } finally {
      await cloud.close();
      restore();
    }
  }

  it("sales closed (the default) answers 503 without PAYMENT-REQUIRED", async () => {
    await refused({ billing: { salesOpen: false, requireSession: true, mainnet: false } }, "sales_closed");
  });

  it("a stale rate answers 503 without PAYMENT-REQUIRED", async () => {
    const old = new Date(Date.now() - 10 * DAY).toISOString();
    await refused({ assets: { wcspr: { tokensPerUsd: "585", rateSetAt: old, rateMaxAgeHours: 168 } } }, "rate_stale");
  });

  it("a facilitator that is down at start leaves /pay at 503, the rest of the service up", async () => {
    const restore = quiet();
    const cloud = await tempCloud(OPEN);
    try {
      const token = await signIn(cloud, throwawayKey());
      const res = await fetch(`${cloud.url}/pay/tools/team_month`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.status, 503);
      assert.equal(res.headers.get("payment-required"), null);
      assert.equal((await fetch(`${cloud.url}/health`)).status, 200);
    } finally {
      await cloud.close();
      restore();
    }
  });
});
