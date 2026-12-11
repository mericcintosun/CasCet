import assert from "node:assert/strict";
import { appendFileSync, chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, mock } from "node:test";
import type { PaymentReceipt } from "@cascet/core";
import { ReceiptStore, ingestHeaders, isLoopbackHostname, makeEventPusher } from "./store.js";

const WINDOWS = process.platform === "win32";

function receipt(id: string, extra: Partial<PaymentReceipt> = {}): PaymentReceipt {
  return {
    id,
    createdAt: "2026-11-01T00:00:00.000Z",
    network: "casper:casper-test",
    server: "s",
    tool: "t",
    payer: "p",
    payTo: "q",
    amountRaw: "1",
    asset: "a",
    assetSymbol: "TST",
    status: "settled",
    ...extra,
  };
}

describe("ReceiptStore", () => {
  it("persists updates (e.g. the anchor hash) and keeps the latest version per id on reload", () => {
    const dir = mkdtempSync(join(tmpdir(), "cascet-store-test-"));
    try {
      const path = join(dir, "nested", "receipts.jsonl");
      const store = new ReceiptStore(path);
      const r1 = receipt("r1");
      store.add(r1);
      store.add(receipt("r2", { status: "unknown" }));
      r1.anchoredTxHash = "ab".repeat(32);
      store.update(r1);
      assert.equal(readFileSync(path, "utf8").trim().split("\n").length, 3, "append-only log");
      const reloaded = new ReceiptStore(path).list();
      assert.deepEqual(reloaded.map(r => r.id), ["r1", "r2"]);
      assert.equal(reloaded[0]?.anchoredTxHash, "ab".repeat(32));
      assert.equal(reloaded[1]?.status, "unknown");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps write-ahead authorization records apart from receipts and drops long-expired ones on load", () => {
    const dir = mkdtempSync(join(tmpdir(), "cascet-store-test-"));
    try {
      const path = join(dir, "receipts.jsonl");
      const nowMs = 1_800_000_000_000;
      const store = new ReceiptStore(path, () => nowMs);
      const record = (nonce: string, validBefore: number) => ({
        kind: "authorization" as const,
        payer: `00${"aa".repeat(32)}`,
        nonce,
        validBefore,
        paymentId: `p-${nonce}`,
        tool: "t",
        createdAt: "2027-01-15T08:00:00.000Z",
      });
      store.add(receipt("r1"));
      store.appendAuthorization(record("live", nowMs / 1_000 + 60));
      store.appendAuthorization(record("old", nowMs / 1_000 - 7_200));
      appendFileSync(path, "{corrupt\n");
      const reloaded = new ReceiptStore(path, () => nowMs);
      assert.deepEqual(reloaded.list().map(r => r.id), ["r1"], "authorization records are not receipts");
      assert.deepEqual(reloaded.authorizations().map(r => r.nonce), ["live"]);
      assert.deepEqual(store.authorizations(), [], "records appended by this process are not re-read");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("creates its folder 0700 and the log 0600, so other users of the machine cannot read it", { skip: WINDOWS }, () => {
    const dir = mkdtempSync(join(tmpdir(), "cascet-store-test-"));
    try {
      const path = join(dir, ".cascet", "receipts.jsonl");
      const store = new ReceiptStore(path);
      assert.equal(statSync(join(dir, ".cascet")).mode & 0o777, 0o700);
      store.appendAuthorization({
        kind: "authorization",
        payer: `00${"aa".repeat(32)}`,
        nonce: "bb".repeat(32),
        validBefore: 1,
        paymentId: "p1",
        tool: "t",
        createdAt: "2026-11-01T00:00:00.000Z",
      });
      assert.equal(statSync(path).mode & 0o777, 0o600, "the first write creates the file");
      const other = join(dir, "receipt-first.jsonl");
      new ReceiptStore(other).add(receipt("r1"));
      assert.equal(statSync(other).mode & 0o777, 0o600, "a receipt can be the first write too");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("restricts a log that an older gateway left open to others, and says so", { skip: WINDOWS }, () => {
    const dir = mkdtempSync(join(tmpdir(), "cascet-store-test-"));
    const warnings: string[] = [];
    const spy = mock.method(console, "warn", (_format: unknown, line: unknown) => void warnings.push(String(line)));
    try {
      const path = join(dir, "receipts.jsonl");
      writeFileSync(path, `${JSON.stringify(receipt("r1"))}\n`);
      chmodSync(path, 0o644);
      const store = new ReceiptStore(path);
      assert.deepEqual(store.list().map(r => r.id), ["r1"]);
      assert.equal(statSync(path).mode & 0o777, 0o600);
      assert.deepEqual(warnings, [
        `[gateway] the receipt log ${path} was open to other users of this machine (mode 0644): it is now 0600, open to its owner only`,
      ]);
      warnings.length = 0;
      new ReceiptStore(path);
      assert.deepEqual(warnings, [], "a private log is left alone");
      chmodSync(path, 0o640);
      new ReceiptStore(path, Date.now, { platform: "win32" });
      assert.equal(statSync(path).mode & 0o777, 0o640, "Windows has no mode bits to check");
    } finally {
      spy.mock.restore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("makeEventPusher", () => {
  it("recognizes loopback hosts", () => {
    for (const host of ["localhost", "127.0.0.1", "127.1.2.3", "[::1]"]) assert.equal(isLoopbackHostname(host), true, host);
    for (const host of ["example.com", "10.0.0.1", "127.example.com"]) assert.equal(isLoopbackHostname(host), false, host);
  });

  it("never sends the ingest token in clear text to a remote host", () => {
    assert.equal(ingestHeaders(new URL("http://dashboard.example/api/ingest"), "tok").authorization, undefined);
    assert.equal(ingestHeaders(new URL("https://dashboard.example/api/ingest"), "tok").authorization, "Bearer tok");
    assert.equal(ingestHeaders(new URL("http://localhost:3939/api/ingest"), "tok").authorization, "Bearer tok");
    assert.equal(ingestHeaders(new URL("https://dashboard.example/api/ingest"), undefined).authorization, undefined);
  });

  it("sends the ingest token to a local dashboard", async () => {
    const seen: Array<string | undefined> = [];
    const server = http.createServer((req, res) => {
      seen.push(req.headers.authorization);
      req.resume();
      req.on("end", () => res.end());
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", () => resolve()));
    try {
      const push = makeEventPusher(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/ingest`, "tok");
      push({ type: "server-offline", server: "s" });
      const deadline = Date.now() + 2_000;
      while (seen.length === 0 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
      assert.deepEqual(seen, ["Bearer tok"]);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
