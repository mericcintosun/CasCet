import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gatewayQuote } from "./config";
import { readGatewayPrices } from "../gateways/prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { limitCoverage, quoteToolsOf } from "./limit-coverage";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, PRICES)!;
const TOOLS = quoteToolsOf(PRICES)!;
const WCSPR = OFFICIAL_WCSPR["casper:casper-test"];
const CX402 = PUBLIC_TEST_GATEWAY.assets[1]!.hash;
const tokens = (n: number) => String(BigInt(Math.round(n * 100)) * 10_000_000n);

test("the tool ids line up with the quote's prices, in registry order", () => {
  assert.deepEqual(TOOLS, { gatewayId: PUBLIC_TEST_GATEWAY.id, toolIds: PUBLIC_TEST_GATEWAY.tools.map((t) => t.id) });
  assert.equal(QUOTE.tokens[0]!.pricesRaw.length, TOOLS.toolIds.length);
  assert.equal(quoteToolsOf(null), null);
});

test("the preset's 1 WCSPR refuses every tool; 12 WCSPR is the whole-token limit that lets all through", () => {
  const refused = limitCoverage(QUOTE, TOOLS, [WCSPR], 9, tokens(1))!;
  assert.equal(refused.symbol, "WCSPR");
  assert.equal(refused.passCount, 0);
  assert.deepEqual(
    refused.tools.map((t) => [t.toolId, t.tokens, t.pass]),
    [
      ["get_cspr_market_data", "5.85", false],
      ["get_rwa_price", "11.7", false],
      ["get_defi_yields", "11.7", false],
    ],
  );
  assert.equal(refused.enough, "12");

  const all = limitCoverage(QUOTE, TOOLS, [WCSPR], 9, tokens(12))!;
  assert.equal(all.passCount, 3);

  const some = limitCoverage(QUOTE, TOOLS, [WCSPR], 9, tokens(6))!;
  assert.deepEqual(some.tools.map((t) => t.pass), [true, false, false]);

  // No per-call limit (opted out): every tool passes.
  const open = limitCoverage(QUOTE, TOOLS, [WCSPR], 9, null)!;
  assert.equal(open.passCount, 3);
});

test("no answer without exactly one priced token with the form's decimals, or for another gateway", () => {
  assert.equal(limitCoverage(null, TOOLS, [WCSPR], 9, tokens(1)), null);
  assert.equal(limitCoverage(QUOTE, null, [WCSPR], 9, tokens(1)), null);
  assert.equal(limitCoverage(QUOTE, { ...TOOLS, gatewayId: "other" }, [WCSPR], 9, tokens(1)), null);
  assert.equal(limitCoverage(QUOTE, TOOLS, [WCSPR, CX402], 9, tokens(1)), null);
  assert.equal(limitCoverage(QUOTE, TOOLS, ["ab".repeat(32)], 9, tokens(1)), null);
  assert.equal(limitCoverage(QUOTE, TOOLS, [WCSPR], 6, tokens(1)), null);
  const cx = limitCoverage(QUOTE, TOOLS, [CX402], 9, tokens(1))!;
  assert.equal(cx.symbol, "CX402");
  assert.deepEqual(cx.tools.map((t) => t.tokens), ["0.5", "1", "1"]);
  assert.equal(cx.passCount, 3);
  assert.equal(cx.enough, "1");
});
