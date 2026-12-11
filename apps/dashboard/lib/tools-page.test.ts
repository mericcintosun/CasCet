import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices, type GatewayPrices, type ToolPrice } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS, type Gateway } from "./gateways";
import { BANNED_PHRASES, SET_LIMITS_HREF } from "./site";
import {
  TOOLS_COPY,
  checkCommands,
  checksNotes,
  formatUtcDateTime,
  hasLiveChecks,
  networkHeading,
  paymentNote,
  presetHrefFor,
  priceText,
  priceView,
  pricesAsOfText,
} from "./tools-page";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const DISCOVERY = fixture("public-test-gateway.x402.json") as { items: { resource: string }[] };
const LIVE_PRICES = readGatewayPrices(PUBLIC_TEST_GATEWAY, DISCOVERY, fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"));

/** A made-up mainnet gateway, to check the wording does not depend on the one gateway listed today. */
const MAINNET_GATEWAY: Gateway = {
  ...PUBLIC_TEST_GATEWAY,
  id: "example-mainnet",
  name: "Example gateway",
  network: "casper:casper",
  mcpUrl: "https://gateway.example/mcp",
  discoveryUrl: "https://gateway.example/.well-known/x402.json",
  assets: [{ hash: OFFICIAL_WCSPR["casper:casper"], label: TOKEN_LABELS.wcsprMainnet, symbol: "WCSPR", decimals: 9, issuer: "official" }],
};

test("the page's wording never uses a banned phrase", () => {
  const texts = [
    ...Object.values(TOOLS_COPY),
    ...checksNotes(),
    networkHeading("casper:casper-test"),
    networkHeading("casper:casper"),
    paymentNote(PUBLIC_TEST_GATEWAY),
    paymentNote(MAINNET_GATEWAY),
    pricesAsOfText(null),
    pricesAsOfText(LIVE_PRICES),
  ];
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
  }
  assert.equal(TOOLS_COPY.heading, "Paid tools your agent can use");
  assert.equal(TOOLS_COPY.title, "Paid tools for AI agents");
});

test("the section headings name the network and say mainnet is planned, never open", () => {
  assert.equal(networkHeading("casper:casper-test"), "Casper testnet · test tokens with no value");
  assert.equal(networkHeading("casper:casper"), "Casper mainnet · planned for January 2027");
});

test("the public test gateway's card links to its /connect preset and shows the live checks", () => {
  assert.equal(presetHrefFor(PUBLIC_TEST_GATEWAY), "/connect?preset=public-test");
  assert.equal(presetHrefFor(PUBLIC_TEST_GATEWAY), SET_LIMITS_HREF);
  assert.equal(hasLiveChecks(PUBLIC_TEST_GATEWAY), true);
  // Another gateway has no preset, and /api/status does not check it.
  assert.equal(presetHrefFor(MAINNET_GATEWAY), null);
  assert.equal(hasLiveChecks(MAINNET_GATEWAY), false);
});

test("each tool shows its USD price and its price in each token, from the live documents", () => {
  assert.ok(LIVE_PRICES);
  const texts = PUBLIC_TEST_GATEWAY.tools.map((tool) => priceText(priceView(LIVE_PRICES.tools.find((t) => t.toolId === tool.id), true)));
  assert.deepEqual(texts, ["$0.01 · 5.85 WCSPR or 0.5 CX402", "$0.02 · 11.7 WCSPR or 1 CX402", "$0.02 · 11.7 WCSPR or 1 CX402"]);
  assert.deepEqual(priceView(LIVE_PRICES.tools[0], true), { kind: "price", usd: "$0.01", tokens: ["5.85 WCSPR", "0.5 CX402"] });
});

test("a price that cannot be shown says so", () => {
  const listed: ToolPrice = LIVE_PRICES!.tools[0]!;
  assert.equal(priceText(priceView(listed, false)), "Price not available");
  assert.equal(priceText(priceView(undefined, true)), "Price not available");
  assert.equal(priceText(priceView({ ...listed, listed: false, usd: null, prices: [] }, true)), "Not offered right now");
  assert.equal(priceText(priceView({ ...listed, prices: [] }, true)), "Price not available");
  // Without /pricing the token amounts still show, with no dollar value.
  assert.equal(priceText(priceView({ ...listed, usd: null }, true)), "5.85 WCSPR or 0.5 CX402");
});

test("the payment note names the tokens as the registry does, and says test tokens have no value", () => {
  assert.equal(paymentNote(PUBLIC_TEST_GATEWAY), "Paid in Wrapped CSPR (official, testnet) or CX402 (CasCet test token): test tokens with no value.");
  assert.equal(paymentNote(MAINNET_GATEWAY), "Paid in Wrapped CSPR (official).");
  const three = { ...PUBLIC_TEST_GATEWAY, assets: [...PUBLIC_TEST_GATEWAY.assets, { ...PUBLIC_TEST_GATEWAY.assets[1]!, label: "Third" }] };
  assert.equal(paymentNote(three), "Paid in Wrapped CSPR (official, testnet), CX402 (CasCet test token) or Third: test tokens with no value.");
});

test("dates are written in UTC, the same for every visitor", () => {
  assert.equal(formatUtcDateTime("2026-12-10T22:45:26.198Z"), "10 Dec 2026, 22:45 UTC");
  assert.equal(formatUtcDateTime("2027-01-05T03:07:00+02:00"), "5 Jan 2027, 01:07 UTC");
});

test("the line under the prices gives their date, or says they could not be read", () => {
  const prices: GatewayPrices = { gatewayId: PUBLIC_TEST_GATEWAY.id, asOf: "2026-12-10T22:45:26.198Z", tools: [] };
  assert.equal(pricesAsOfText(prices), "Prices from the gateway's own list, as of 10 Dec 2026, 22:45 UTC.");
  assert.equal(pricesAsOfText(null), "The gateway's prices could not be read just now. They show again once it answers.");
});

test("the 'Check it yourself' commands list the prices and call a paid tool the gateway really lists", () => {
  const commands = checkCommands(PUBLIC_TEST_GATEWAY);
  assert.deepEqual(
    commands.map((c) => c.code),
    [
      "curl -s https://cascet.mericcintosun.com/.well-known/x402.json",
      'curl -s -o /dev/null -w "%{http_code}\\n" -X POST https://cascet.mericcintosun.com/tools/get_cspr_market_data -H "content-type: application/json" -d "{}"',
    ],
  );
  assert.ok(DISCOVERY.items.some((item) => item.resource === "https://cascet.mericcintosun.com/tools/get_cspr_market_data"));
  assert.deepEqual(checkCommands({ ...PUBLIC_TEST_GATEWAY, tools: [] }).length, 1);
  // Each copy button says which command it copies.
  assert.deepEqual(
    commands.map((c) => c.label),
    ["the price list command", "the unpaid call command"],
  );
});

test("the notes under the live checks give the real timings", () => {
  const [timing, history, paid] = checksNotes();
  assert.equal(timing, "The checks run from this website at most every 30 seconds. This panel asks again every minute while it is open.");
  assert.match(history!, /No history/);
  assert.match(paid!, /No check pays/);
});
