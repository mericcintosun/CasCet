import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { playground as en } from "../i18n/en/playground";
import { playground as tr } from "../i18n/tr/playground";
import { authorizeCall, type SimSpent } from "./policy-sim";
import {
  PLAYGROUND_CALLS,
  PLAYGROUND_DEFAULTS,
  SIM_SELLERS,
  SIM_SELLER_IDS,
  SIM_TOKENS,
  SIM_TOKEN_IDS,
  isCents,
  simLimits,
} from "./scenario";

test("the sample payees and tokens are visibly made up and none of them is real", () => {
  const registry = readFileSync(new URL("../gateways/registry.ts", import.meta.url), "utf8").toLowerCase();
  const realHex = new Set(registry.match(/[0-9a-f]{64,66}/g) ?? []);
  assert.ok(realHex.size >= 4, "the registry's keys and hashes were read");
  const synthetic = [...SIM_SELLER_IDS.map((id) => SIM_SELLERS[id].payTo), ...SIM_TOKEN_IDS.map((id) => SIM_TOKENS[id].hash)];
  assert.equal(new Set(synthetic).size, synthetic.length);
  for (const value of synthetic) {
    assert.match(value, /^(?:00)?([0-9a-f]{2})\1{31}$/, `${value} is one byte repeated`);
    for (const real of realHex) assert.ok(!real.includes(value.slice(-64)), `${value} is not a real key or hash`);
  }
});

test("every sample call has a price in whole cents and a name for its tool, seller and token in both languages", () => {
  assert.equal(new Set(PLAYGROUND_CALLS.map((c) => c.id)).size, PLAYGROUND_CALLS.length);
  for (const call of PLAYGROUND_CALLS) {
    assert.ok(isCents(call.cents), call.id);
    for (const t of [en, tr]) {
      assert.ok(t.tools[call.toolId] && t.sellers[call.sellerId] && t.tokens[call.tokenId], call.id);
    }
  }
  for (const bad of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) assert.ok(!isCents(bad), String(bad));
});

test("the starting limits turn into the simulator's limits, and a budget that is not cents is refused", () => {
  assert.deepEqual(simLimits({ ...PLAYGROUND_DEFAULTS }), {
    allowedPayTo: [SIM_SELLERS.data.payTo, SIM_SELLERS.research.payTo],
    allowedAssets: [SIM_TOKENS.wcspr.hash],
    maxPerCallRaw: "5",
    maxSessionRaw: "12",
  });
  assert.throws(() => simLimits({ ...PLAYGROUND_DEFAULTS, perCall: 0 }));
  assert.throws(() => simLimits({ ...PLAYGROUND_DEFAULTS, perSession: 2.5 }));
});

test("with the starting limits each of the four limits blocks one sample call", () => {
  const limits = simLimits({ ...PLAYGROUND_DEFAULTS });
  let spent: SimSpent = {};
  const run = (id: string) => {
    const call = PLAYGROUND_CALLS.find((c) => c.id === id)!;
    const step = authorizeCall(limits, { payTo: SIM_SELLERS[call.sellerId].payTo, asset: SIM_TOKENS[call.tokenId].hash, amountRaw: String(call.cents) }, spent);
    spent = step.spent;
    return step.decision.ok ? "paid" : step.decision.limit;
  };
  assert.deepEqual(
    ["cspr", "gold", "yields", "gold-other", "report", "unknown", "cspr"].map(run),
    ["paid", "paid", "paid", "asset", "perCall", "payTo", "session"],
  );
  assert.equal(spent[SIM_TOKENS.wcspr.hash], "12");
});
