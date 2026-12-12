import { test } from "node:test";
import assert from "node:assert/strict";
import { FEE_PAYER_DOWN_MOTES, FEE_PAYER_UP_MOTES, formatCspr, judgeFeePayer, readBalance, readFeePayerList, readSupported } from "./fee-payer";
import { answer, balanceReply, MAINNET_FEE_PAYER, rpcError, SUPPORTED_EARLIER, SUPPORTED_NOW, TESTNET_FEE_PAYER } from "./test-fixtures";

test("readFeePayerList reads the hosted facilitator's current signer list and its earlier fee payer per network", () => {
  // Today: one list for mainnet and testnet, so each account's testnet balance tells which one pays there.
  assert.deepEqual(readFeePayerList(SUPPORTED_NOW, "casper:casper-test"), {
    accounts: [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER],
    networkSpecific: false,
  });
  assert.deepEqual(readFeePayerList(SUPPORTED_EARLIER, "casper:casper-test"), { accounts: [TESTNET_FEE_PAYER], networkSpecific: true });
  assert.deepEqual(readFeePayerList(SUPPORTED_EARLIER, "casper:casper"), { accounts: [MAINNET_FEE_PAYER], networkSpecific: true });
  // A list for the network itself comes before the list for every Casper network.
  assert.deepEqual(
    readFeePayerList({ signers: { "casper:*": [MAINNET_FEE_PAYER], "casper:casper-test": [`Account-Hash-${TESTNET_FEE_PAYER.toUpperCase()}`] } }),
    { accounts: [TESTNET_FEE_PAYER], networkSpecific: true },
  );
});

test("readFeePayerList keeps only strictly formatted account hashes, at most four, once each", () => {
  const hex = (n: number) => n.toString(16).padStart(64, "0");
  const messy = [7, null, "<script>", "ab".repeat(31), "ab".repeat(33), `01${"ab".repeat(32)}`, hex(1), hex(1), ` ${hex(2)} `, hex(3), hex(4), hex(5)];
  assert.deepEqual(readFeePayerList({ signers: { "casper:*": messy } }).accounts, [hex(1), hex(2), hex(3), hex(4)]);
  // A kind of another scheme, or with a malformed fee payer, names nobody (as tools/e2e reads it).
  assert.deepEqual(
    readFeePayerList({
      kinds: [
        { scheme: "upto", network: "casper:casper-test", extra: { feePayer: hex(9) } },
        { scheme: "exact", network: "casper:casper-test", extra: { feePayer: "short" } },
      ],
    }).accounts,
    [],
  );
  for (const doc of [null, "text", [], {}, { kinds: "x", signers: [] }, { signers: { "casper:*": "not a list" } }, { signers: { "casper:*": [] } }]) {
    assert.deepEqual(readFeePayerList(doc).accounts, [], JSON.stringify(doc));
  }
});

test("readSupported names the accounts to read, or says why the fee payer is not checked", () => {
  assert.deepEqual(readSupported(answer(200, SUPPORTED_NOW)), {
    accounts: [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER],
    networkSpecific: false,
    detail: null,
  });
  assert.deepEqual(
    [
      readSupported({ ok: false, reason: "timeout", latencyMs: null }).detail,
      readSupported({ ok: false, reason: "network", latencyMs: null }).detail,
      readSupported({ ok: false, reason: "too-large", latencyMs: 30 }).detail,
      readSupported(answer(503, "busy")).detail,
      readSupported(answer(301, "")).detail,
      readSupported(answer(200, "<html>")).detail,
      readSupported(answer(200, { kinds: [], extensions: [], signers: {} })).detail,
    ],
    [
      "not checked: the facilitator did not answer in time",
      "not checked: could not connect to the facilitator",
      "not checked: the facilitator's answer was too large to read",
      "not checked: the facilitator answered HTTP 503",
      "not checked: the facilitator answered HTTP 301",
      "not checked: the facilitator's answer was not valid JSON",
      "not checked: the facilitator names no fee payer for Casper testnet",
    ],
  );
});

test("readBalance reads the balance of a query_balance answer and nothing else", () => {
  assert.equal(readBalance(answer(200, balanceReply("9976860000000"))), 9_976_860_000_000n);
  assert.equal(readBalance(answer(200, balanceReply("0"))), 0n);
  const malformed = [rpcError, { result: { balance: 12 } }, { result: { balance: "-1" } }, { result: { balance: "1e9" } }, { result: { balance: "1".repeat(31) } }, { result: {} }, "not json"];
  for (const body of malformed) assert.equal(readBalance(answer(200, body)), null, JSON.stringify(body));
  assert.equal(readBalance(answer(500, balanceReply("1"))), null);
  assert.equal(readBalance({ ok: false, reason: "timeout", latencyMs: null }), null);
});

test("formatCspr rounds down to two decimals and groups thousands", () => {
  assert.deepEqual(
    [9_976_860_000_000n, 2_145_235_542n, 10_000_000_000n, 5_200_000_000n, 2_999_999_999n, 0n, 1_234_567_890_123_456_789n].map(formatCspr),
    ["9,976.86", "2.14", "10", "5.2", "2.99", "0", "1,234,567,890.12"],
  );
});

test("judgeFeePayer: 10 CSPR or more passes, under 3 fails, and in between it is degraded", () => {
  assert.equal(FEE_PAYER_UP_MOTES, 10_000_000_000n);
  assert.equal(FEE_PAYER_DOWN_MOTES, 3_000_000_000n);
  const one = (motes: bigint) => judgeFeePayer([{ account: TESTNET_FEE_PAYER, motes }], true);
  assert.deepEqual(one(9_976_860_000_000n), { state: "up", detail: "fee payer 81d557c9… holds 9,976.86 CSPR" });
  assert.deepEqual(one(FEE_PAYER_UP_MOTES), { state: "up", detail: "fee payer 81d557c9… holds 10 CSPR" });
  assert.deepEqual(one(FEE_PAYER_UP_MOTES - 1n), { state: "degraded", detail: "fee payer 81d557c9… holds 9.99 CSPR, which is running low" });
  assert.deepEqual(one(FEE_PAYER_DOWN_MOTES), { state: "degraded", detail: "fee payer 81d557c9… holds 3 CSPR, which is running low" });
  assert.deepEqual(one(FEE_PAYER_DOWN_MOTES - 1n), {
    state: "down",
    detail: "fee payer 81d557c9… holds 2.99 CSPR, too little to keep settling payments",
  });
  // The hosted testnet fee payer on 2026-11-01 (tools/e2e/src/demo-matrix.ts).
  assert.equal(one(2_145_235_542n).state, "down");
});

test("judgeFeePayer: every fee payer of the network must be funded; across networks the funded account is the fee payer", () => {
  const funded = { account: TESTNET_FEE_PAYER, motes: 50_000_000_000n };
  const empty = { account: MAINNET_FEE_PAYER, motes: 0n };
  assert.deepEqual(judgeFeePayer([funded, empty], true), {
    state: "down",
    detail: "fee payer d8af1dc2… holds 0 CSPR, the lowest of 2, too little to keep settling payments",
  });
  assert.deepEqual(judgeFeePayer([empty, funded], false), { state: "up", detail: "fee payer 81d557c9… holds 50 CSPR" });
  assert.deepEqual(judgeFeePayer([], true), { state: "skipped", detail: "not checked: the fee payer's balance could not be read" });
});
