import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices, type GatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY as GATEWAY, type Gateway } from "./gateways";
import { formatUtcDateTime, homePriceRows, tokenName } from "./home-prices";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const FETCHED_AT = new Date("2026-12-11T12:00:00Z");
const live = () => readGatewayPrices(GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), FETCHED_AT)!;
const WCSPR = GATEWAY.assets[0]!.hash;
const CX402 = GATEWAY.assets[1]!.hash;

test("the live prices give one row per tool: dollars, then the price in test Wrapped CSPR", () => {
  assert.deepEqual(homePriceRows(GATEWAY, live()), [
    { toolId: "get_cspr_market_data", listed: true, usd: "$0.01", amount: "5.85 test WCSPR" },
    { toolId: "get_rwa_price", listed: true, usd: "$0.02", amount: "11.7 test WCSPR" },
    { toolId: "get_defi_yields", listed: true, usd: "$0.02", amount: "11.7 test WCSPR" },
  ]);
});

test("no prices, or prices of another gateway, give no rows", () => {
  assert.equal(homePriceRows(GATEWAY, null), null);
  assert.equal(homePriceRows(GATEWAY, { ...live(), gatewayId: "another-gateway" }), null);
});

test("a tool the gateway does not list right now is marked, with no price", () => {
  const prices = live();
  prices.tools[1] = { toolId: "get_rwa_price", listed: false, usd: null, prices: [] };
  prices.tools.pop();
  assert.deepEqual(homePriceRows(GATEWAY, prices)!.slice(1), [
    { toolId: "get_rwa_price", listed: false, usd: null, amount: null },
    { toolId: "get_defi_yields", listed: false, usd: null, amount: null },
  ]);
});

test("without a dollar price the token amount remains, and without a token price the dollars remain", () => {
  const prices = live();
  prices.tools[0] = { ...prices.tools[0]!, usd: null };
  prices.tools[1] = { ...prices.tools[1]!, prices: [] };
  const rows = homePriceRows(GATEWAY, prices)!;
  assert.deepEqual(rows[0], { toolId: "get_cspr_market_data", listed: true, usd: null, amount: "5.85 test WCSPR" });
  assert.deepEqual(rows[1], { toolId: "get_rwa_price", listed: true, usd: "$0.02", amount: null });
});

test("CasCet's own token is named as a test token, never as Wrapped CSPR", () => {
  const prices: GatewayPrices = live();
  prices.tools[0] = { ...prices.tools[0]!, prices: [...prices.tools[0]!.prices].reverse() };
  assert.equal(homePriceRows(GATEWAY, prices)![0]!.amount, "0.5 CX402 (CasCet test token)");
  assert.equal(tokenName(GATEWAY, CX402), "CX402 (CasCet test token)");
  assert.equal(tokenName(GATEWAY, WCSPR), "test WCSPR");
  const mainnet: Gateway = { ...GATEWAY, network: "casper:casper" };
  assert.equal(tokenName(mainnet, WCSPR), "WCSPR");
  assert.equal(tokenName(GATEWAY, "f".repeat(64)), null);
});

test("dates are shown in UTC, to the minute", () => {
  assert.equal(formatUtcDateTime("2026-12-11T01:23:01.744Z"), "2026-12-11 01:23 UTC");
  assert.equal(formatUtcDateTime("2026-12-11T23:59:59+02:00"), "2026-12-11 21:59 UTC");
  assert.equal(formatUtcDateTime("not a date"), null);
});
