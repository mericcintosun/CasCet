import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { fakeSettledReceipt, signIn, tempCloud, throwawayKey, type TempCloud, type ThrowawayKey } from "../testing.js";
import { module as supportModule } from "./index.js";

let clock = Date.parse("2027-01-10T00:00:00Z");
const now = () => new Date(clock);

let cloud: TempCloud;
let customer: ThrowawayKey;
let other: ThrowawayKey;
let customerToken: string;
let otherToken: string;
let adminToken: string;
let orderId: string;
let paymentId: string;

before(async () => {
  cloud = await tempCloud({}, { now, modules: [supportModule] });
  customer = throwawayKey("ed25519");
  other = throwawayKey("secp256k1");
  const receipt = fakeSettledReceipt({ payer: customer.accountHash, tool: "setup_quickstart" });
  const recorded = cloud.ctx.ledger.recordPayment({ receipt, sku: "setup_quickstart" });
  paymentId = recorded.paymentId;
  const effect = recorded.effects.find(e => e.kind === "order");
  assert.ok(effect && effect.kind === "order");
  orderId = effect.orderId;
  customerToken = await signIn(cloud, customer);
  otherToken = await signIn(cloud, other);
  adminToken = await signIn(cloud, cloud.adminKey);
});
after(async () => {
  await cloud.close();
});

async function call(method: string, path: string, token: string | undefined, body?: unknown) {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${cloud.url}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

function auditCount(action: string): number {
  const row = cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = ?").get(action) as { n: number };
  return Number(row.n);
}

const intake = { contact: "partner@example.com", links: ["https://github.com/example/server"], notes: "Testnet first." };

describe("support orders and intake", () => {
  it("lists the customer's own orders only", async () => {
    const mine = await call("GET", "/v1/orders", customerToken);
    assert.equal(mine.status, 200);
    assert.equal(mine.body.orders.length, 1);
    assert.equal(mine.body.orders[0].status, "awaiting_intake");
    assert.equal(mine.body.orders[0].hoursTotal, 8);
    const theirs = await call("GET", "/v1/orders", otherToken);
    assert.equal(theirs.body.orders.length, 0);
    assert.equal((await call("GET", "/v1/orders", undefined)).status, 401);
  });

  it("refuses intake on someone else's order", async () => {
    const res = await call("POST", `/v1/orders/${orderId}/intake`, otherToken, intake);
    assert.equal(res.status, 404);
    const row = cloud.ctx.db.sql.prepare("SELECT status, intake_json FROM orders WHERE id = ?").get(orderId) as { status: string; intake_json: string | null };
    assert.equal(row.status, "awaiting_intake");
    assert.equal(row.intake_json, null);
  });

  it("refuses secret-looking intake and stores nothing", async () => {
    const res = await call("POST", `/v1/orders/${orderId}/intake`, customerToken, { ...intake, notes: "password: hunter2" });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "secret_refused");
    assert.match(res.body.error.message, /never send keys, passwords or seed phrases/);
  });

  it("accepts the owner's intake and moves the order to intake_received", async () => {
    const res = await call("POST", `/v1/orders/${orderId}/intake`, customerToken, intake);
    assert.equal(res.status, 200);
    assert.equal(res.body.order.status, "intake_received");
    assert.equal(res.body.order.intakeReceived, true);
  });
});

describe("admin routes", () => {
  it("refuse a non-admin key and a missing session", async () => {
    const res = await call("GET", "/v1/admin/orders", customerToken);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "forbidden");
    assert.equal((await call("POST", "/v1/admin/grants", customerToken, {})).status, 403);
    assert.equal((await call("GET", "/v1/admin/accounts", undefined)).status, 401);
  });

  it("refuse an admin session older than 10 minutes", async () => {
    const start = clock;
    try {
      clock += 11 * 60_000;
      const res = await call("GET", "/v1/admin/payments", adminToken);
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, "stale_session");
    } finally {
      clock = start;
    }
  });

  it("list and update orders, with an audit entry", async () => {
    const list = await call("GET", "/v1/admin/orders?status=intake_received", adminToken);
    assert.equal(list.status, 200);
    assert.equal(list.body.orders.length, 1);
    assert.equal(list.body.orders[0].intake.contact, "partner@example.com");
    const before = auditCount("admin.order.update");
    const upd = await call("POST", `/v1/admin/orders/${orderId}`, adminToken, { status: "in_progress", hoursUsed: 2, adminNote: "kickoff call done" });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.order.status, "in_progress");
    assert.equal(upd.body.order.hoursUsed, 2);
    assert.equal(auditCount("admin.order.update"), before + 1);
    assert.equal((await call("POST", `/v1/admin/orders/${orderId}`, adminToken, { status: "refunded" })).status, 400);
  });

  it("refuse a pilot grant past pilot.endsAt and write a valid one", async () => {
    const late = await call("POST", "/v1/admin/grants", adminToken, {
      publicKey: other.publicKey,
      product: "team",
      until: "2027-04-01T00:00:00Z",
      reason: "design partner",
    });
    assert.equal(late.status, 400);
    assert.equal(late.body.error.code, "past_pilot");
    const before = auditCount("admin.grant");
    const okGrant = await call("POST", "/v1/admin/grants", adminToken, {
      publicKey: other.publicKey,
      product: "team",
      until: "2027-03-31T23:59:59Z",
      reason: "design partner",
      source: "pilot",
    });
    assert.equal(okGrant.status, 200);
    assert.equal(okGrant.body.entitlement.state, "pilot");
    assert.equal(auditCount("admin.grant"), before + 1);
    const adminGrant = await call("POST", "/v1/admin/grants", adminToken, {
      accountId: okGrant.body.accountId,
      product: "hosted_gateway",
      until: "2027-06-01T00:00:00Z",
      reason: "support case",
      source: "admin",
    });
    assert.equal(adminGrant.status, 200);
    assert.equal(adminGrant.body.entitlement.state, "active");
  });

  it("records a refund once, marks the order refunded, and refuses a second one", async () => {
    const count = () => Number((cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM ledger_entries WHERE kind = 'refund'").get() as { n: number }).n);
    const tx = "ab".repeat(32);
    const first = await call("POST", "/v1/admin/refunds", adminToken, { paymentId, txHash: tx, note: "pilot ended early" });
    assert.equal(first.status, 200);
    assert.equal(first.body.order, orderId);
    assert.equal(count(), 1);
    const second = await call("POST", "/v1/admin/refunds", adminToken, { paymentId, txHash: tx, note: "again" });
    assert.equal(second.status, 409);
    assert.equal(count(), 1);
    const row = cloud.ctx.db.sql.prepare("SELECT status FROM orders WHERE id = ?").get(orderId) as { status: string };
    assert.equal(row.status, "refunded");
    assert.equal(auditCount("admin.refund"), 1);
    assert.equal((await call("POST", "/v1/admin/refunds", adminToken, { paymentId: "nope", txHash: tx, note: "x" })).status, 404);
  });

  it("show accounts and payments, and verify the ledger", async () => {
    const accounts = await call("GET", "/v1/admin/accounts", adminToken);
    assert.equal(accounts.status, 200);
    assert.ok(accounts.body.accounts.length >= 3);
    const payments = await call("GET", "/v1/admin/payments", adminToken);
    assert.equal(payments.body.payments.length, 1);
    assert.equal(payments.body.payments[0].refundTxHash, "ab".repeat(32));
    const verify = await call("POST", "/v1/admin/ledger/verify", adminToken);
    assert.equal(verify.status, 200);
    assert.equal(verify.body.ok, true);
    // Two money entries plus one chained entry per entitlement change (grants, the refund's end).
    assert.ok(verify.body.entries >= 2);
    assert.equal(auditCount("admin.ledger.verify"), 1);
  });
});

describe("rate limits", () => {
  /** A request through the local proxy, which names the client in X-Forwarded-For. */
  async function from(client: string, method: string, path: string, token: string) {
    const res = await fetch(`${cloud.url}${path}`, { method, headers: { authorization: `Bearer ${token}`, "x-forwarded-for": client } });
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  }

  it("limit the routes per client IP, 120 a minute (the ledger check walks the whole chain)", async () => {
    for (let i = 0; i < 120; i++) assert.equal((await from("203.0.113.70", "POST", "/v1/admin/ledger/verify", adminToken)).status, 200);
    const refused = await from("203.0.113.70", "POST", "/v1/admin/ledger/verify", adminToken);
    assert.equal(refused.status, 429);
    assert.equal(refused.body.error.code, "rate_limited");
    // The bucket is the client's, not the route's or the proxy's.
    assert.equal((await from("203.0.113.70", "GET", "/v1/orders", customerToken)).status, 429);
    assert.equal((await from("203.0.113.71", "POST", "/v1/admin/ledger/verify", adminToken)).status, 200);
  });

  it("limit customer routes per account as well, 60 a minute, whatever IP each request comes from", async () => {
    const token = await signIn(cloud, throwawayKey());
    for (let i = 0; i < 60; i++) assert.equal((await from(`198.51.100.${i + 1}`, "GET", "/v1/orders", token)).status, 200);
    const refused = await from("198.51.100.200", "GET", "/v1/orders", token);
    assert.equal(refused.status, 429);
    assert.equal(refused.body.error.code, "rate_limited");
    assert.equal((await from("198.51.100.200", "GET", "/v1/orders", customerToken)).status, 200);
  });
});
