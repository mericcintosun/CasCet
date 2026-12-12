import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { approxUsd, gatewayQuote } from "./quote";
import { tokensToRaw } from "./amounts";
import { readGatewayPrices } from "../gateways/prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { formatUtcDate } from "../shared/format-date";

const WCSPR_TESTNET = OFFICIAL_WCSPR["casper:casper-test"];
const CX402 = PUBLIC_TEST_GATEWAY.assets.find((a) => a.issuer === "cascet-test")!.hash;

/** The public test gateway's live documents of 2026-12-11 (lib/fixtures). */
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const LIVE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, LIVE_PRICES);
const rawOf = (tokens: string, decimals = 9): string => {
  const r = tokensToRaw(tokens, decimals);
  if (!r.ok) throw new Error(r.error);
  return r.raw;
};

test("the live prices condense to one dated rate per token", () => {
  assert.ok(QUOTE);
  assert.equal(QUOTE.gatewayId, PUBLIC_TEST_GATEWAY.id);
  assert.equal(QUOTE.mcpUrl, PUBLIC_TEST_GATEWAY.mcpUrl);
  assert.equal(QUOTE.network, "casper:casper-test");
  assert.equal(formatUtcDate(QUOTE.asOf), "11 Dec 2026");
  assert.deepEqual(QUOTE.tokens, [
    { asset: WCSPR_TESTNET, symbol: "WCSPR", decimals: 9, perUsd: "585", pricesRaw: ["5850000000", "11700000000", "11700000000"] },
    { asset: CX402, symbol: "CX402", decimals: 9, perUsd: "50", pricesRaw: ["500000000", "1000000000", "1000000000"] },
  ]);
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, null), null, "unreadable prices: no ≈ $ and no hint");
  const unlisted = { ...LIVE_PRICES, tools: LIVE_PRICES.tools.map((t) => ({ ...t, listed: false, prices: [] })) };
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, unlisted), null);
  assert.equal(gatewayQuote({ ...PUBLIC_TEST_GATEWAY, id: "another" }, LIVE_PRICES), null, "prices of another gateway");
  // A tool with no price in a token: that token gets no rate and no hint.
  const partial = {
    ...LIVE_PRICES,
    tools: LIVE_PRICES.tools.map((t, i) => (i === 0 ? { ...t, prices: t.prices.filter((p) => p.asset !== CX402) } : t)),
  };
  const cx = gatewayQuote(PUBLIC_TEST_GATEWAY, partial)!.tokens.find((t) => t.asset === CX402)!;
  assert.deepEqual([cx.perUsd, cx.pricesRaw], [null, []]);
  // Tools that imply different rates: no single rate to show.
  const mixed = {
    ...LIVE_PRICES,
    tools: LIVE_PRICES.tools.map((t, i) => (i === 0 ? { ...t, prices: t.prices.map((p) => ({ ...p, perUsd: "600" })) } : t)),
  };
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, mixed)!.tokens[0]!.perUsd, null);
  assert.equal(formatUtcDate("not a date"), null);
  assert.equal(formatUtcDate("2027-01-05T23:59:59Z"), "5 Jan 2027");
});

test("≈ $ at the gateway's rate: two significant digits under a dollar, cents from a dollar up", () => {
  const usd = (tokens: string) => approxUsd(rawOf(tokens), 9, "585");
  assert.equal(usd("1"), "0.0017");
  assert.equal(usd("12"), "0.021");
  assert.equal(usd("60"), "0.10");
  assert.equal(usd("5.85"), "0.010");
  assert.equal(usd("1000"), "1.71");
  assert.equal(approxUsd(rawOf("5"), 9, "50"), "0.10");
  assert.equal(approxUsd("1", 0, "0.5"), "2.00");
  for (const [raw, decimals, rate] of [
    ["", 9, "585"],
    ["x", 9, "585"],
    ["1", 9, "0"],
    ["1", 9, "-1"],
    ["1", 9, "1e3"],
    ["1", 19, "585"],
  ] as const) {
    assert.equal(approxUsd(raw, decimals, rate), null, `${raw} ${decimals} ${rate}`);
  }
  assert.equal(approxUsd("1", 18, "585"), null, "rounds to nothing");
  assert.equal(approxUsd("1", 18, "0.2"), "0.000000000000000005", "one digit at the finest step, never a crash");
  assert.equal(approxUsd("1", 9, "585"), "0.0000000000017", "one raw unit");
});
