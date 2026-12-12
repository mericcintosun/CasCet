import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fakeSettledReceipt, tempCloud, type TempCloud } from "../testing.js";
import { backupKeygen, createBackup, restoreCheck, runBackup } from "./backup.js";

let cloud: TempCloud;
const dir = mkdtempSync(join(tmpdir(), "cascet-cloud-backup-test-"));

function listAll(root: string): string[] {
  return (readdirSync(root, { recursive: true, withFileTypes: true }) as Array<{ isFile(): boolean; name: string; parentPath: string }>)
    .filter(e => e.isFile())
    .map(e => join(e.parentPath, e.name).slice(root.length + 1));
}

before(async () => {
  cloud = await tempCloud({}, { modules: [] });
  for (const sku of ["hosted_gateway_month", "credit_small", "setup_full"] as const) {
    cloud.ctx.ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: sku }), sku });
  }
  mkdirSync(join(cloud.dataDir, "billing"), { recursive: true });
  writeFileSync(join(cloud.dataDir, "billing", "receipts.jsonl"), '{"id":"r1"}\n');
  mkdirSync(join(cloud.dataDir, "tenants", "demo"), { recursive: true });
  writeFileSync(join(cloud.dataDir, "tenants", "demo", "receipts.jsonl"), '{"id":"r2"}\n');
  // Things that must never be in a backup.
  writeFileSync(join(cloud.dataDir, "kek"), "k".repeat(32), { mode: 0o600 });
  writeFileSync(join(cloud.dataDir, "tenants", "demo", "secret_key.pem"), "-----BEGIN PRIVATE KEY-----\n", { mode: 0o600 });
});
after(async () => {
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("backup", () => {
  it("backs up, seals and passes the restore check", async () => {
    const identity = join(dir, "owner", "backup-identity.pem");
    const recipient = backupKeygen(identity);
    const out = join(dir, "sealed");
    const result = await createBackup({ dataDir: cloud.dataDir, out, recipientHex: recipient });
    assert.equal(result.manifest.ledgerEntries, 5);
    assert.equal(result.manifest.ledgerHead?.seq, 5);
    assert.equal(result.manifest.integrity, "ok");
    assert.deepEqual(result.manifest.files.map(f => f.name).sort(), ["billing/receipts.jsonl", "cloud.db", "tenants/demo/receipts.jsonl"]);
    const files = listAll(out).sort();
    assert.deepEqual(files, [
      "billing/receipts.jsonl.sealed",
      "cloud.db.sealed",
      "manifest.json.sealed",
      "tenants/demo/receipts.jsonl.sealed",
    ]);
    for (const file of files) {
      const data = readFileSync(join(out, file));
      assert.ok(!data.includes("SQLite format"), `${file} is sealed`);
      assert.ok(!data.includes("BEGIN"), `${file} has no PEM`);
    }

    const check = restoreCheck({ inDir: out, identityPath: identity });
    assert.equal(check.ledgerEntries, 5);
    assert.equal(check.integrity, "ok");

    // Through the CLI entry, into an explicit empty dir.
    const lines: string[] = [];
    const restored = join(dir, "restored");
    await runBackup(["--restore-check", `--in=${out}`, `--identity=${identity}`, `--out=${restored}`], {}, l => lines.push(l));
    assert.match(lines[0]!, /restore check ok: 3 files/);
    assert.ok(listAll(restored).includes("cloud.db"));

    // Wrong identity and tampering are refused.
    const otherIdentity = join(dir, "owner", "other.pem");
    backupKeygen(otherIdentity);
    assert.throws(() => restoreCheck({ inDir: out, identityPath: otherIdentity }), /cannot open/);
    const sealedDb = join(out, "cloud.db.sealed");
    const bytes = readFileSync(sealedDb);
    bytes[bytes.length - 1]! ^= 1;
    writeFileSync(sealedDb, bytes);
    assert.throws(() => restoreCheck({ inDir: out, identityPath: identity }), /cannot open/);
  });

  it("writes a plaintext bundle without a recipient and checks it", async () => {
    const out = join(dir, "plain");
    const lines: string[] = [];
    await runBackup([`--out=${out}`, `--data-dir=${cloud.dataDir}`], {}, l => lines.push(l));
    assert.match(lines[0]!, /NOT SEALED/);
    const files = listAll(out).sort();
    assert.deepEqual(files, ["billing/receipts.jsonl", "cloud.db", "manifest.json", "tenants/demo/receipts.jsonl"]);
    // Neither the KEK ("kek") nor a PEM key file from the data dir, wherever it sits.
    const keyFile = /^(?:kek|.*\.pem)$/;
    assert.ok(keyFile.test("kek") && keyFile.test("secret_key.pem"));
    assert.ok(!files.some(f => keyFile.test(f.slice(f.lastIndexOf("/") + 1))));
    assert.equal(restoreCheck({ inDir: out }).ledgerEntries, 5);
  });

  it("restore-check --previous refuses a ledger that does not contain the older backup's head", async () => {
    const older = join(dir, "older");
    await createBackup({ dataDir: cloud.dataDir, out: older });
    cloud.ctx.ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: "credit_small" }), sku: "credit_small" });
    const newer = join(dir, "newer");
    await createBackup({ dataDir: cloud.dataDir, out: newer });
    assert.ok(restoreCheck({ inDir: newer, previousManifest: join(older, "manifest.json") }).ledgerEntries > 5);
    // A manifest whose head is not in this ledger (a rewritten chain) is refused.
    const fake = JSON.parse(readFileSync(join(older, "manifest.json"), "utf8")) as { ledgerHead: { seq: number; entryHash: string } };
    fake.ledgerHead.entryHash = "0".repeat(64);
    writeFileSync(join(dir, "fake-manifest.json"), JSON.stringify(fake));
    assert.throws(() => restoreCheck({ inDir: newer, previousManifest: join(dir, "fake-manifest.json") }), /ledger was rewritten/);
  });

  it("refuses an identity file that group or others can read", async () => {
    const identity = join(dir, "owner", "loose.pem");
    const out = join(dir, "sealed-loose");
    await createBackup({ dataDir: cloud.dataDir, out, recipientHex: backupKeygen(identity) });
    chmodSync(identity, 0o640);
    assert.throws(() => restoreCheck({ inDir: out, identityPath: identity }), /readable by others/);
    chmodSync(identity, 0o600);
    assert.equal(restoreCheck({ inDir: out, identityPath: identity }).integrity, "ok");
  });

  it("refuses a non-empty out dir", async () => {
    const out = join(dir, "busy");
    mkdirSync(out);
    writeFileSync(join(out, "old"), "x");
    await assert.rejects(createBackup({ dataDir: cloud.dataDir, out }), /not empty/);
    await assert.rejects(runBackup([`--out=${out}`, `--data-dir=${cloud.dataDir}`], {}, () => undefined), /not empty/);
  });

  it("refuses a bad recipient and unknown options", async () => {
    await assert.rejects(createBackup({ dataDir: cloud.dataDir, out: join(dir, "x1"), recipientHex: "abcd" }), /X25519/);
    await assert.rejects(runBackup(["--bogus"], {}, () => undefined), /unknown backup option/);
  });
});
