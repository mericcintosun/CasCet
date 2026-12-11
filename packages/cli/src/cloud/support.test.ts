import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "../args.js";
import { runCloud } from "./index.js";
import { intakeLooksSecret } from "./support.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  pemPath: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  close(): Promise<void>;
  ctx: { ledger: { recordPayment(i: { receipt: unknown; sku: string }): { effects: Array<{ kind: string; orderId?: string }> } } };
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
let key: Key;
let orderId: string;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-support-test-"));

before(async () => {
  process.env.CASCET_CLOUD_SESSION_FILE = join(dir, "session.json");
  testing = (await import(TESTING)) as CloudTesting;
  const support = (await import(SUPPORT_MODULE)) as { module: unknown };
  cloud = await testing.tempCloud({}, { modules: [support.module] });
  key = testing.throwawayKey("ed25519");
  const recorded = cloud.ctx.ledger.recordPayment({
    receipt: testing.fakeSettledReceipt({ payer: key.accountHash, tool: "support_block_5h" }),
    sku: "support_block_5h",
  });
  orderId = recorded.effects.find(e => e.kind === "order")!.orderId!;
});
after(async () => {
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

async function cli(...words: string[]): Promise<string[]> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...parts: unknown[]) => void lines.push(parts.join(" "));
  try {
    await runCloud(parseArgs(["cloud", ...words, `--url=${cloud.url}`, `--key=${key.pemPath}`]));
  } finally {
    console.log = original;
  }
  return lines;
}

describe("cascet cloud support", () => {
  it("lists orders and sends an intake", async () => {
    const before = await cli("support", "orders");
    assert.match(before.join("\n"), new RegExp(`${orderId}  support_block_5h  awaiting_intake  hours 0/5  intake missing`));
    const file = join(dir, "intake.json");
    writeFileSync(file, JSON.stringify({ contact: "@partner", links: ["https://example.com/repo"], notes: "Two tools." }));
    const sent = await cli("support", "intake", orderId, `--file=${file}`);
    assert.match(sent[0]!, /intake received/);
    const afterList = await cli("support", "orders");
    assert.match(afterList.join("\n"), /intake_received .*intake received|intake_received/);
  });

  it("refuses to send a secret-looking intake before any request", async () => {
    const file = join(dir, "bad.json");
    writeFileSync(file, JSON.stringify({ contact: "@partner", notes: "-----BEGIN PRIVATE KEY-----\nabc" }));
    await assert.rejects(cli("support", "intake", orderId, `--file=${file}`), /refusing to send/);
    assert.equal(intakeLooksSecret("password: x"), true);
    assert.equal(intakeLooksSecret(`hash ${"a".repeat(64)}`), true);
    assert.equal(intakeLooksSecret("plain notes"), false);
  });

  it("refuses unknown options", async () => {
    await assert.rejects(cli("support", "orders", "--bogus"), /unknown option/);
  });
});
