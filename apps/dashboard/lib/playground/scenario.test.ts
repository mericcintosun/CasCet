import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices, type GatewayPrices } from "../gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "../gateways";
import { authorizeCall, type SimSpent } from "./policy-sim";
import {
  PLAYGROUND_DEFAULTS,
  SIM_SELLERS,
  SIM_SELLER_IDS,
  SIM_TOKENS,
  SIM_TOKEN_IDS,
  parseLimitAmount,
  playgroundScenario,
  simLimits,
  toRawUnits,
  toWholeUnits,
  type PlaygroundCall,
} from "./scenario";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const FIXTURE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T12:00:00Z"),
);

const prices = (): GatewayPrices => {
  assert.ok(FIXTURE_PRICES);
  return structuredClone(FIXTURE_PRICES);
};
const amounts = (calls: PlaygroundCall[]) => calls.map((c) => [c.id, c.amountRaw, c.amount, c.usd]);

test("the sample payees and tokens are visibly made up and none of them is real", () => {
  const registry = readFileSync(new URL("../gateways.ts", import.meta.url), "utf8").toLowerCase();
  const realHex = new Set(registry.match(/[0-9a-f]{64,66}/g) ?? []);
  assert.ok(realHex.size >= 4, "the registry's keys and hashes were read");
  const synthetic = [...SIM_SELLER_IDS.map((id) => SIM_SELLERS[id].payTo), ...SIM_TOKEN_IDS.map((id) => SIM_TOKENS[id].hash)];
  assert.equal(new Set(synthetic).size, synthetic.length);
  for (const value of synthetic) {
    assert.match(value, /^(?:00)?([0-9a-f]{2})\1{31}$/, `${value} is one byte repeated`);
    for (const real of realHex) assert.ok(!real.includes(value.slice(-64)), `${value} is not a real key or hash`);
  }
  for (const id of SIM_SELLER_IDS) assert.match(SIM_SELLERS[id].payTo, /^00[0-9a-f]{64}$/);
  for (const id of SIM_TOKEN_IDS) assert.match(SIM_TOKENS[id].hash, /^[0-9a-f]{64}$/);
});

test("whole tokens and raw units convert exactly, both ways", () => {
  assert.equal(toRawUnits("12"), "12000000000");
  assert.equal(toRawUnits("5.85"), "5850000000");
  assert.equal(toRawUnits("0.5"), "500000000");
  assert.equal(toRawUnits("0.000000001"), "1");
  assert.equal(toRawUnits("012"), "12000000000");
  assert.equal(toRawUnits(" 30 "), "30000000000");
  assert.equal(toRawUnits("0"), "0");
  assert.equal(toRawUnits("3", 0), "3");
  for (const bad of ["", "-1", "1e3", "1.0000000001", "abc", "1,5", ".5", "5."]) assert.throws(() => toRawUnits(bad), bad);
  for (const whole of ["12", "5.85", "0.5", "0.000000001", "29.25"]) assert.equal(toWholeUnits(toRawUnits(whole)), whole);
  assert.equal(toWholeUnits(29_250_000_000n), "29.25");
});

test("a typed budget is usable only when it is a number above zero", () => {
  assert.equal(parseLimitAmount("12"), "12000000000");
  assert.equal(parseLimitAmount("0.5"), "500000000");
  for (const bad of ["0", "0.0", "", "-3", "twelve", "1.0000000001"]) assert.equal(parseLimitAmount(bad), null, bad);
});

test("the controls turn into the simulator's limits; a switched-off limit is null", () => {
  assert.deepEqual(simLimits({ ...PLAYGROUND_DEFAULTS }), {
    allowedPayTo: [SIM_SELLERS.data.payTo, SIM_SELLERS.research.payTo],
    allowedAssets: [SIM_TOKENS.wcspr.hash],
    maxPerCallRaw: "12000000000",
    maxSessionRaw: "30000000000",
  });
  assert.deepEqual(simLimits({ payTo: null, tokens: null, perCall: null, perSession: null }), {
    allowedPayTo: null,
    allowedAssets: null,
    maxPerCallRaw: null,
    maxSessionRaw: null,
  });
});

test("without live prices the public test tools show the fixture's prices, marked as not live", () => {
  const scenario = playgroundScenario(null);
  assert.equal(scenario.pricesAsOf, null);
  assert.ok(scenario.calls.every((c) => !c.live));
  // The fallback is exactly what the gateway's documents of 2026-12-11 say.
  assert.deepEqual(amounts(scenario.calls), amounts(playgroundScenario(prices()).calls));
  assert.deepEqual(amounts(scenario.calls), [
    ["market", "5850000000", "5.85", "0.01"],
    ["rwa", "11700000000", "11.7", "0.02"],
    ["yields", "11700000000", "11.7", "0.02"],
    ["market-cx402", "500000000", "0.5", "0.01"],
    ["report", "20000000000", "20", null],
    ["look-alike", "2000000000", "2", null],
  ]);
});

test("live prices replace the fallback for the public test tools only", () => {
  const live = prices();
  live.tools[0]!.prices[0]!.amountRaw = "6000000000";
  live.tools[0]!.usd = "0.011";
  const scenario = playgroundScenario(live);
  assert.equal(scenario.pricesAsOf, live.asOf);
  const byId = new Map(scenario.calls.map((c) => [c.id, c]));
  assert.equal(byId.get("market")!.amountRaw, "6000000000");
  assert.equal(byId.get("market")!.amount, "6");
  assert.equal(byId.get("market")!.usd, "0.011");
  assert.equal(byId.get("market")!.live, true);
  assert.equal(byId.get("report")!.live, false);
  assert.equal(byId.get("look-alike")!.live, false);

  // A tool the gateway does not list right now keeps the fallback price.
  const unlisted = prices();
  unlisted.tools[1]!.listed = false;
  const rwa = playgroundScenario(unlisted).calls.find((c) => c.id === "rwa")!;
  assert.deepEqual([rwa.amountRaw, rwa.live], ["11700000000", false]);

  // Prices of another gateway are ignored.
  const other = { ...prices(), gatewayId: "someone-else" };
  const scenario2 = playgroundScenario(other);
  assert.equal(scenario2.pricesAsOf, null);
  assert.ok(scenario2.calls.every((c) => !c.live));
});

test("with the starting limits each of the four limits refuses one sample call", () => {
  const scenario = playgroundScenario(prices());
  const limits = simLimits(scenario.defaults);
  let spent: SimSpent = {};
  const run = (id: string) => {
    const call = scenario.calls.find((c) => c.id === id)!;
    const step = authorizeCall(limits, { payTo: SIM_SELLERS[call.sellerId].payTo, asset: SIM_TOKENS[call.tokenId].hash, amountRaw: call.amountRaw }, spent);
    spent = step.spent;
    return step.decision.ok ? "paid" : step.decision.limit;
  };
  assert.deepEqual(
    ["market", "rwa", "yields", "market-cx402", "report", "look-alike", "market"].map(run),
    ["paid", "paid", "paid", "asset", "perCall", "payTo", "session"],
  );
  assert.equal(toWholeUnits(spent[SIM_TOKENS.wcspr.hash]!), "29.25");
});

test("the defaults are copies: changing a scenario's defaults does not change the next one", () => {
  const first = playgroundScenario(null);
  first.defaults.payTo.push("lookalike");
  assert.deepEqual(playgroundScenario(null).defaults.payTo, ["data", "research"]);
});
