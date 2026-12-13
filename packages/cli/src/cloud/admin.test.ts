import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "../args.js";
import { runCloud } from "./index.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  pemPath: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  adminKey: Key;
  close(): Promise<void>;
  ctx: {
    ledger: { recordPayment(i: { receipt: unknown; sku: string }): { paymentId: string; effects: Array<{ kind: string; orderId?: string }> } };
    db: { sql: { prepare(s: string): { all(...a: unknown[]): unknown[] } } };
  };
}
interface CloudTesting {
  tempCloud(overrides?: Record<string, unknown>, opts?: { modules?: unknown[] }): Promise<Cloud>;
  throwawayKey(alg?: "ed25519" | "secp256k1"): Key;
  fakeSettledReceipt(partial?: Record<string, unknown>): unknown;
}

const TESTING = "../../../cloud/src/testing.js";
const SUPPORT_MODULE = "../../../cloud/src/support/index.js";

let testing: CloudTesting;
let cloud: Cloud;
let customer: Key;
let orderId: string;
let paymentId: string;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-admin-test-"));

before(async () => {
  process.env.CASCET_CLOUD_SESSION_FILE = join(dir, "session.json");
  testing = (await import(TESTING)) as CloudTesting;
  const support = (await import(SUPPORT_MODULE)) as { module: unknown };
  cloud = await testing.tempCloud({}, { modules: [support.module] });
  customer = testing.throwawayKey("ed25519");
  const recorded = cloud.ctx.ledger.recordPayment({
    receipt: testing.fakeSettledReceipt({ payer: customer.accountHash, tool: "setup_quickstart" }),
    sku: "setup_quickstart",
  });
  paymentId = recorded.paymentId;
  orderId = recorded.effects.find(e => e.kind === "order")!.orderId!;
});
after(async () => {
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

async function admin(key: Key, ...words: string[]): Promise<string> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...parts: unknown[]) => void lines.push(parts.join(" "));
  try {
    await runCloud(parseArgs(["cloud", "admin", ...words, `--url=${cloud.url}`, `--key=${key.pemPath}`]));
  } finally {
    console.log = original;
  }
  return lines.join("\n");
}

describe("cascet cloud admin", () => {
  it("refuses a key that is not an admin", async () => {
    await assert.rejects(admin(customer, "orders"), /not a CasCet Cloud admin/);
  });

  it("lists and updates orders", async () => {
    assert.match(await admin(cloud.adminKey, "orders"), new RegExp(`${orderId}  setup_quickstart  awaiting_intake`));
    const out = await admin(cloud.adminKey, "order", orderId, "--status=in_progress", "--hours-used=3", "--note=kickoff");
    assert.match(out, /in_progress, hours 3\/8/);
    assert.match(await admin(cloud.adminKey, "orders", "--status=in_progress"), /note: kickoff/);
  });

  it("grants a pilot period and refuses one past the pilot end", async () => {
    const out = await admin(cloud.adminKey, "grant", customer.publicKey, "team", "--until=2027-03-31T23:59:59Z", "--reason=design partner");
    assert.match(out, /pilot grant: team .* until 2027-03-31T23:59:59.000Z \(now pilot\)/);
    await assert.rejects(admin(cloud.adminKey, "grant", customer.publicKey, "team", "--until=2027-05-01T00:00:00Z", "--reason=x"), /past the pilot end/);
    assert.match(await admin(cloud.adminKey, "accounts"), /team=pilot/);
  });

  it("records a refund once and verifies the ledger", async () => {
    const tx = "cd".repeat(32);
    assert.match(await admin(cloud.adminKey, "refund", paymentId, `--tx=${tx}`, "--note=test refund"), /order .* marked refunded/);
    await assert.rejects(admin(cloud.adminKey, "refund", paymentId, `--tx=${tx}`, "--note=again"), /already has a refund/);
    assert.match(await admin(cloud.adminKey, "payments"), new RegExp(`REFUNDED tx ${tx}`));
    // Two money entries plus the chained entitlement entries of the grants.
    assert.match(await admin(cloud.adminKey, "ledger-verify"), /ledger ok: \d+ entries/);
    const actions = (cloud.ctx.db.sql.prepare("SELECT action FROM audit_log ORDER BY id").all() as Array<{ action: string }>).map(r => r.action);
    for (const a of ["admin.order.update", "admin.grant", "admin.refund", "admin.ledger.verify"]) assert.ok(actions.includes(a), a);
  });

  it("checks arguments before any request", async () => {
    await assert.rejects(admin(cloud.adminKey, "refund", paymentId, "--tx=nothex", "--note=x"), /64-hex/);
    await assert.rejects(admin(cloud.adminKey, "grant", customer.publicKey, "team", "--reason=x"), /--until/);
    await assert.rejects(admin(cloud.adminKey, "nope"), /usage: cascet cloud admin/);
  });
});
