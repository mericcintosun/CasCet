import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLI_SPEC } from "./connect-config";
import { formatUnits, readGatewayPrices } from "./gateway-prices";
import { CONNECT_PRESETS, OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY as GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";
import * as home from "./home-content";
import { toRawUnits } from "./playground/scenario";
import { centsOf } from "./seller-pricing";
import { BANNED_PHRASES } from "./site";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const prices = readGatewayPrices(GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"))!;

/** The price of a tool in official test Wrapped CSPR, in whole tokens. */
const wcsprPrice = (toolId: string) => {
  const tool = prices.tools.find((t) => t.toolId === toolId);
  const price = tool?.prices.find((p) => p.asset === OFFICIAL_WCSPR["casper:casper-test"]);
  assert.ok(price, `no test Wrapped CSPR price for ${toolId}`);
  return price.amount;
};

/** Every string reachable from a module's exports. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test("the worked example is a real tool of the public test gateway, at its real price", () => {
  assert.ok(GATEWAY.tools.some((t) => t.id === home.EXAMPLE_TOOL.id));
  assert.equal(wcsprPrice(home.EXAMPLE_TOOL.id), home.EXAMPLE_TOOL.price);
  assert.equal(home.EXAMPLE_NETWORK_LABEL, "Casper testnet");
});

test("under the raised limit every tool of the gateway is paid, within the session limit", () => {
  const perCall = Number(home.EXAMPLE_LIMITS.perCall);
  assert.equal(prices.tools.length, GATEWAY.tools.length);
  for (const tool of prices.tools) assert.ok(Number(wcsprPrice(tool.toolId)) <= perCall, tool.toolId);
  assert.ok(perCall <= Number(home.EXAMPLE_LIMITS.perSession));
});

test("the /connect preset refuses the first call, and its session limit is the example's", () => {
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.equal(home.PRESET_PER_CALL, "1");
  for (const tool of prices.tools) assert.ok(Number(wcsprPrice(tool.toolId)) > Number(home.PRESET_PER_CALL), tool.toolId);
  assert.equal(formatUnits(preset.maxSessionRaw, preset.decimals), home.EXAMPLE_LIMITS.perSession);
});

test("the session's raw amounts are the example's, as the bridge reads them, with the bridge's own reason", () => {
  const tool = prices.tools.find((t) => t.toolId === home.EXAMPLE_TOOL.id);
  const price = tool?.prices.find((p) => p.asset === OFFICIAL_WCSPR["casper:casper-test"]);
  assert.equal(home.EXAMPLE_TOOL_PRICE_RAW, price?.amountRaw);
  assert.equal(formatUnits(home.EXAMPLE_TOOL_PRICE_RAW, 9), home.EXAMPLE_TOOL.price);
  assert.equal(home.EXAMPLE_PER_CALL_RAW, toRawUnits(home.EXAMPLE_LIMITS.perCall));
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.deepEqual(home.PRESET_LIMITS_RAW, { perCall: preset.maxPerCallRaw, perSession: preset.maxSessionRaw });
  assert.ok(BigInt(home.EXAMPLE_TOOL_PRICE_RAW) > BigInt(home.PRESET_LIMITS_RAW.perCall), "the example price is refused");
  assert.ok(BigInt(home.EXAMPLE_TOOL_PRICE_RAW) <= BigInt(home.EXAMPLE_PER_CALL_RAW), "and paid after the raise");
  // The session prints the bridge's reason for a price over the per-call limit (lib/home-session.test.ts pins the line).
  const policy = readFileSync(new URL("../../../packages/client/src/policy.ts", import.meta.url), "utf8");
  assert.ok(policy.includes("`price ${amount} exceeds the per-call budget ${this.maxPerCall}`"));
});

test("the seller's command pins the CLI release of the site, and the fallback price is whole cents", () => {
  assert.equal(home.SELLER_WRAP_COMMAND, `npx ${CLI_SPEC} wrap`);
  assert.equal(home.SELLER_WRAP_COMMAND, "npx @cascet/cli@0.1.1 wrap");
  assert.equal(centsOf(home.SELLER_EXAMPLE.usd), 2);
  assert.match(home.SELLER_EXAMPLE.toolId, /^[a-z_]+$/);
});

test("the settle times are ordered, and the same ones the /sell FAQ quotes", () => {
  const s = home.SETTLE_SECONDS;
  assert.ok(0 < s.min && s.min <= s.median && s.median <= s.max);
  assert.equal(s.payments, 27);
  assert.deepEqual([Math.round(s.min), Math.round(s.max), Math.round(s.median)], [4, 14, 11]);
});

test("no homepage data uses a banned phrase, a timed claim or a 2027 date", () => {
  const texts = strings(home);
  assert.ok(texts.length > 10, "the scan found the data");
  for (const text of texts) {
    for (const phrase of [...BANNED_PHRASES, "audited by"]) {
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    }
    assert.doesNotMatch(text, /\b(five|5)[ -]minutes?\b/i);
    assert.ok(!text.includes("2027"), text);
  }
});
