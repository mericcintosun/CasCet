import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, it } from "node:test";
import { openDb, type CloudDb } from "./db.js";
import { createLedger, type Ledger } from "./ledger.js";
import { fakeSettledReceipt, throwawayKey } from "./testing.js";

const DAY = 86_400_000;

/** verifyChain without the head (it changes with every entry). */
function chainOk(ledger: Ledger): { ok: boolean; entries?: number } {
  const r = ledger.verifyChain();
  return r.ok ? { ok: true, entries: r.entries } : { ok: false };
}
const dirs: string[] = [];
after(() => dirs.forEach(dir => rmSync(dir, { recursive: true, force: true })));

function fresh(now: () => Date = () => new Date()): { db: CloudDb; ledger: Ledger; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "cascet-ledger-test-"));
  dirs.push(dir);
  const path = join(dir, "data", "cloud.db");
  const db = openDb(path);
  return { db, ledger: createLedger(db, { graceDays: 7, suspendDays: 30, now }), path };
}

describe("db", () => {
  it("migrates, is 0600 in a 0700 dir, and passes integrity_check", () => {
    const { db, path } = fresh();
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.equal(statSync(join(path, "..")).mode & 0o777, 0o700);
    assert.equal(db.integrityCheck(), "ok");
    db.close();
    const again = openDb(path);
    assert.equal(again.integrityCheck(), "ok");
    again.close();
  });

  it("UPDATE and DELETE on ledger_entries abort", () => {
    const { db, ledger } = fresh();
    ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: "credit_small" }), sku: "credit_small" });
    assert.throws(() => db.sql.exec("UPDATE ledger_entries SET usd_nano = 1"), /append-only/);
    assert.throws(() => db.sql.exec("DELETE FROM ledger_entries"), /append-only/);
    db.close();
  });

  it("tx rolls back on a throw", () => {
    const { db } = fresh();
    assert.throws(() =>
      db.tx(() => {
        db.sql.prepare("INSERT INTO accounts(id, created_at) VALUES ('acc_x', 'now')").run();
        throw new Error("boom");
      }),
    );
    assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM accounts").get()?.n, 0);
    db.close();
  });

  it("backupTo writes a usable copy", async () => {
    const { db, ledger, path } = fresh();
    ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "team_month" });
    const out = join(path, "..", "backup.db");
    await db.backupTo(out);
    const copy = openDb(out);
    assert.equal(createLedger(copy, { graceDays: 7, suspendDays: 30 }).verifyChain().ok, true);
    copy.close();
    db.close();
  });
});

describe("ledger", () => {
  it("records a payment once per receipt id", () => {
    const { db, ledger } = fresh();
    const receipt = fakeSettledReceipt({ tool: "team_month" });
    const first = ledger.recordPayment({ receipt, sku: "team_month" });
    const second = ledger.recordPayment({ receipt, sku: "team_month" });
    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(first.paymentId, receipt.id);
    assert.deepEqual(second.effects, first.effects);
    assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM payments").get()?.n, 1);
    assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM ledger_entries WHERE kind = 'payment'").get()?.n, 1);
    db.close();
  });

  it("refuses receipts that are not settled with a tx hash", () => {
    const { db, ledger } = fresh();
    assert.throws(() => ledger.recordPayment({ receipt: fakeSettledReceipt({ status: "unknown" }), sku: "team_month" }), /not settled/);
    assert.throws(() => ledger.recordPayment({ receipt: fakeSettledReceipt({ txHash: undefined }), sku: "team_month" }), /not settled/);
    db.close();
  });

  it("two subscription purchases give 60 days", () => {
    const t0 = new Date("2027-04-01T00:00:00Z");
    const { db, ledger } = fresh(() => t0);
    const payer = `00${"cd".repeat(32)}`;
    ledger.recordPayment({ receipt: fakeSettledReceipt({ payer }), sku: "hosted_gateway_month" });
    const second = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer }), sku: "hosted_gateway_month" });
    const effect = second.effects[0];
    assert.equal(effect?.kind, "subscription");
    assert.equal(effect?.kind === "subscription" ? effect.endsAt : "", new Date(t0.getTime() + 60 * DAY).toISOString());
    const state = ledger.entitlementState(second.accountId, "hosted_gateway", new Date(t0.getTime() + 45 * DAY));
    assert.equal(state.state, "active");
    db.close();
  });

  it("support_month gives a subscription and an order; packages give orders", () => {
    const { db, ledger } = fresh();
    const month = ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "support_month" });
    assert.deepEqual(month.effects.map(e => e.kind).sort(), ["order", "subscription"]);
    const setup = ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "setup_full" });
    assert.equal(setup.effects.length, 1);
    assert.equal(setup.effects[0]?.kind === "order" ? setup.effects[0].hours : 0, 20);
    const order = db.sql.prepare("SELECT status FROM orders WHERE payment_id = ?").get(setup.paymentId);
    assert.equal(order?.status, "awaiting_intake");
    db.close();
  });

  it("credit balance, usage fee once, refund", () => {
    const { db, ledger } = fresh();
    const payer = `00${"ef".repeat(32)}`;
    const small = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer, priceUsd: "$0.01" }), sku: "credit_small" });
    ledger.recordPayment({ receipt: fakeSettledReceipt({ payer, priceUsd: "$0.05" }), sku: "credit_large" });
    const account = small.accountId;
    assert.equal(ledger.creditBalanceNano(account), 60_000_000n);
    assert.equal(ledger.chargeUsageFee({ accountId: account, receiptId: "r-1", feeNano: 1_000n, refTxHash: "aa" }), true);
    assert.equal(ledger.chargeUsageFee({ accountId: account, receiptId: "r-1", feeNano: 1_000n }), false);
    assert.equal(ledger.creditBalanceNano(account), 59_999_000n);
    ledger.recordRefund({ paymentId: small.paymentId, txHash: "bb".repeat(32), note: "test refund" });
    ledger.recordRefund({ paymentId: small.paymentId, txHash: "bb".repeat(32), note: "test refund" });
    assert.equal(ledger.creditBalanceNano(account), 49_999_000n);
    assert.deepEqual(chainOk(ledger), { ok: true, entries: 6 });
    db.close();
  });

  it("refund ends the subscription and shifts the queued period", () => {
    let t = new Date("2027-04-01T00:00:00Z");
    const { db, ledger } = fresh(() => t);
    const payer = `00${"ab".repeat(32)}`;
    const first = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer }), sku: "team_month" });
    const second = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer }), sku: "team_month" });
    const id = first.accountId;
    assert.equal(ledger.entitlementState(id, "team").endsAt, "2027-05-31T00:00:00.000Z");
    // Ten days in, the first month is refunded: it ends now, the queued one moves up by the 20 unused days.
    t = new Date("2027-04-11T00:00:00Z");
    ledger.recordRefund({ paymentId: first.paymentId, txHash: "cd".repeat(32), note: "refund" });
    const rows = db.sql.prepare("SELECT ref, starts_at, ends_at FROM entitlements ORDER BY id").all() as Array<{ ref: string; starts_at: string; ends_at: string }>;
    assert.deepEqual(
      rows.map(r => [r.ref, r.starts_at, r.ends_at]),
      [
        [first.paymentId, "2027-04-01T00:00:00.000Z", "2027-04-11T00:00:00.000Z"],
        [second.paymentId, "2027-04-11T00:00:00.000Z", "2027-05-11T00:00:00.000Z"],
      ],
    );
    assert.deepEqual(ledger.entitlementState(id, "team"), { state: "active", endsAt: "2027-05-11T00:00:00.000Z", source: "paid" });
    // Refunding the queued month too: nothing is left, and the plan is in grace from now.
    ledger.recordRefund({ paymentId: second.paymentId, txHash: "ce".repeat(32), note: "refund" });
    assert.equal(ledger.entitlementState(id, "team").state, "grace");
    assert.equal(chainOk(ledger).ok, true);
    db.close();
  });

  it("a pilot grant moves an overlapping paid period to after the pilot, keeping its unused days", () => {
    let t = new Date("2027-01-05T00:00:00Z");
    const { db, ledger } = fresh(() => t);
    const payer = `00${"ac".repeat(32)}`;
    const paid = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer }), sku: "hosted_gateway_month" });
    t = new Date("2027-01-15T00:00:00Z");
    ledger.grantPeriod({ accountId: paid.accountId, product: "hosted_gateway", source: "pilot", until: "2027-03-31T00:00:00Z", ref: "admin:pilot-x" });
    const row = db.sql.prepare("SELECT starts_at, ends_at FROM entitlements WHERE ref = ?").get(paid.paymentId) as { starts_at: string; ends_at: string };
    // 20 of the 30 paid days were unused: they start when the pilot ends.
    assert.deepEqual([row.starts_at, row.ends_at], ["2027-03-31T00:00:00.000Z", "2027-04-20T00:00:00.000Z"]);
    assert.equal(ledger.entitlementState(paid.accountId, "hosted_gateway").state, "pilot");
    assert.equal(ledger.entitlementState(paid.accountId, "hosted_gateway", new Date("2027-04-10T00:00:00Z")).state, "active");
    assert.equal(chainOk(ledger).ok, true);
    db.close();
  });

  it("a pending account from a payment is claimed by its key", () => {
    const { db, ledger } = fresh();
    const key = throwawayKey("secp256k1");
    const paid = ledger.recordPayment({ receipt: fakeSettledReceipt({ payer: key.accountHash }), sku: "team_month" });
    assert.equal(db.sql.prepare("SELECT public_key FROM account_keys WHERE account_hash = ?").get(key.accountHash)?.public_key, null);
    assert.equal(ledger.accountForKey(key.publicKey), paid.accountId);
    assert.equal(db.sql.prepare("SELECT public_key FROM account_keys WHERE account_hash = ?").get(key.accountHash)?.public_key, key.publicKey);
    assert.equal(ledger.accountForKey(key.publicKey), paid.accountId);
    db.close();
  });

  it("entitlement states at every boundary", () => {
    const t0 = new Date("2027-04-01T00:00:00Z");
    const { db, ledger } = fresh(() => t0);
    const paid = ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "team_month" });
    const id = paid.accountId;
    const at = (days: number) => new Date(t0.getTime() + days * DAY);
    assert.equal(ledger.entitlementState(id, "team", at(0)).state, "active");
    assert.equal(ledger.entitlementState(id, "team", at(29.9)).state, "active");
    assert.equal(ledger.entitlementState(id, "team", at(31)).state, "grace"); // day 1 after the end
    assert.equal(ledger.entitlementState(id, "team", at(38)).state, "paused"); // day 8
    assert.equal(ledger.entitlementState(id, "team", at(61)).state, "suspended"); // day 31
    assert.equal(ledger.entitlementState(id, "hosted_gateway", at(0)).state, "none");

    const pilotAccount = ledger.accountForPayer(`00${"12".repeat(32)}`);
    ledger.grantPeriod({ accountId: pilotAccount, product: "hosted_gateway", source: "pilot", until: "2027-03-31T23:59:59Z", ref: "admin:pilot-1" });
    ledger.grantPeriod({ accountId: pilotAccount, product: "hosted_gateway", source: "pilot", until: "2027-03-31T23:59:59Z", ref: "admin:pilot-1" });
    assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM entitlements WHERE ref = 'admin:pilot-1'").get()?.n, 1);
    db.close();
  });

  it("pilot state while a pilot period covers now", () => {
    const t0 = new Date("2027-01-10T00:00:00Z");
    const { db, ledger } = fresh(() => t0);
    const account = ledger.accountForPayer(`00${"34".repeat(32)}`);
    ledger.grantPeriod({ accountId: account, product: "team", source: "pilot", until: "2027-03-31T23:59:59Z", ref: "admin:p" });
    assert.equal(ledger.entitlementState(account, "team").state, "pilot");
    assert.equal(ledger.entitlementState(account, "team", new Date("2027-04-02T00:00:00Z")).state, "grace");
    db.close();
  });

  it("verifyChain detects tampering", () => {
    const { db, ledger, path } = fresh();
    for (let i = 0; i < 3; i++) ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "credit_small" });
    assert.deepEqual(chainOk(ledger), { ok: true, entries: 6 });
    db.close();
    const copy = join(path, "..", "tampered.db");
    copyFileSync(path, copy);
    const raw = new DatabaseSync(copy);
    raw.exec("DROP TRIGGER ledger_no_update");
    raw.exec("UPDATE ledger_entries SET credit_delta_nano = 999999999 WHERE seq = 4");
    raw.close();
    const tampered = openDb(copy);
    assert.deepEqual(createLedger(tampered, { graceDays: 7, suspendDays: 30 }).verifyChain(), { ok: false, badSeq: 4 });
    tampered.close();
  });

  it("verifyChain detects an entitlement changed outside the ledger", () => {
    const { db, ledger } = fresh();
    ledger.recordPayment({ receipt: fakeSettledReceipt(), sku: "hosted_gateway_month" });
    assert.equal(chainOk(ledger).ok, true);
    db.sql.prepare("UPDATE entitlements SET ends_at = '2099-01-01T00:00:00.000Z'").run();
    const result = ledger.verifyChain();
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : String(result.reason), /changed outside the ledger/);
    db.close();
  });
});
