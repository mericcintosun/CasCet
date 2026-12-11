import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices } from "./gateway-prices";
import { CONNECT_PRESETS, OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY as GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";
import { EXAMPLE_TOOL_ID, EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW } from "./home-content";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const prices = readGatewayPrices(GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"))!;

test("the worked example is a real tool of the public test gateway, at its real price", () => {
  assert.ok(GATEWAY.tools.some((t) => t.id === EXAMPLE_TOOL_ID));
  const tool = prices.tools.find((t) => t.toolId === EXAMPLE_TOOL_ID);
  const price = tool?.prices.find((p) => p.asset === OFFICIAL_WCSPR["casper:casper-test"]);
  assert.equal(EXAMPLE_TOOL_PRICE_RAW, price?.amountRaw);
});

test("the /connect preset refuses the example call, with the bridge's own reason", () => {
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.deepEqual(PRESET_LIMITS_RAW, { perCall: preset.maxPerCallRaw, perSession: preset.maxSessionRaw });
  assert.ok(BigInt(EXAMPLE_TOOL_PRICE_RAW) > BigInt(PRESET_LIMITS_RAW.perCall), "the example price is refused");
  // refusalOutput() quotes the bridge's reason for a price over the per-call limit (lib/home-view.test.ts pins the line).
  const policy = readFileSync(new URL("../../../packages/client/src/policy.ts", import.meta.url), "utf8");
  assert.ok(policy.includes("`price ${amount} exceeds the per-call budget ${this.maxPerCall}`"));
});
