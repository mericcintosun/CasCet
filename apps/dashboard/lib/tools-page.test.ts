import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices, type ToolPrice } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS, type Gateway } from "./gateways";
import { SET_LIMITS_HREF } from "./site";
import {
  CHECK_YOURSELF_ANCHOR,
  LIVE_CHECKS_ANCHOR,
  PAYMENT_REQUIRED_STATUS,
  SETTLE_SECONDS,
  checkCommands,
  hasLiveChecks,
  presetHrefFor,
  priceState,
  toolRoute,
} from "./tools-page";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const DISCOVERY = fixture("public-test-gateway.x402.json") as { items: { resource: string }[] };
const LIVE_PRICES = readGatewayPrices(PUBLIC_TEST_GATEWAY, DISCOVERY, fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"));

/** A made-up mainnet gateway, to check the facts do not depend on the one gateway listed today. */
const MAINNET_GATEWAY: Gateway = {
  ...PUBLIC_TEST_GATEWAY,
  id: "example-mainnet",
  name: "Example gateway",
  network: "casper:casper",
  mcpUrl: "https://gateway.example/mcp",
  discoveryUrl: "https://gateway.example/.well-known/x402.json",
  assets: [{ hash: OFFICIAL_WCSPR["casper:casper"], label: TOKEN_LABELS.wcsprMainnet, symbol: "WCSPR", decimals: 9, issuer: "official" }],
};

test("the public test gateway links to its /connect preset and has live checks", () => {
  assert.equal(presetHrefFor(PUBLIC_TEST_GATEWAY), "/connect?preset=public-test");
  assert.equal(presetHrefFor(PUBLIC_TEST_GATEWAY), SET_LIMITS_HREF);
  assert.equal(hasLiveChecks(PUBLIC_TEST_GATEWAY), true);
  // Another gateway has no preset, and /api/status does not check it.
  assert.equal(presetHrefFor(MAINNET_GATEWAY), null);
  assert.equal(hasLiveChecks(MAINNET_GATEWAY), false);
});

test("each tool of the live documents has a price; one that cannot be shown says why", () => {
  assert.ok(LIVE_PRICES);
  assert.deepEqual(
    PUBLIC_TEST_GATEWAY.tools.map((tool) => priceState(LIVE_PRICES.tools.find((p) => p.toolId === tool.id), true)),
    ["priced", "priced", "priced"],
  );
  const listed: ToolPrice = LIVE_PRICES.tools[0]!;
  assert.equal(priceState(listed, false), "unread");
  assert.equal(priceState(undefined, true), "unread");
  assert.equal(priceState({ ...listed, listed: false, usd: null, prices: [] }, true), "notOffered");
  assert.equal(priceState({ ...listed, prices: [] }, true), "noPrice");
  // Without /pricing the token amounts still count as a price.
  assert.equal(priceState({ ...listed, usd: null }, true), "priced");
});

test("the 'Check it yourself' commands list the prices and call a paid tool the gateway really lists", () => {
  const commands = checkCommands(PUBLIC_TEST_GATEWAY);
  assert.deepEqual(
    commands.map((c) => [c.id, c.code, c.output]),
    [
      ["list", "curl -s https://cascet.mericcintosun.com/.well-known/x402.json", []],
      [
        "unpaid",
        'curl -s -o /dev/null -w "%{http_code}\\n" -X POST https://cascet.mericcintosun.com/tools/get_cspr_market_data -H "content-type: application/json" -d "{}"',
        ["402"],
      ],
    ],
  );
  assert.equal(PAYMENT_REQUIRED_STATUS, 402);
  assert.ok(DISCOVERY.items.some((item) => item.resource === "https://cascet.mericcintosun.com/tools/get_cspr_market_data"));
  // The terminal shows the long command on three lines that run as they are; joined, they are the copied line.
  assert.deepEqual(commands[0]!.lines, [commands[0]!.code]);
  assert.deepEqual(commands[1]!.lines, [
    'curl -s -o /dev/null -w "%{http_code}\\n" \\',
    "-X POST https://cascet.mericcintosun.com/tools/get_cspr_market_data \\",
    '-H "content-type: application/json" -d "{}"',
  ]);
  for (const command of commands) assert.equal(command.lines.map((line) => line.replace(/ \\$/, "")).join(" "), command.code);
  // A gateway with no tools has only the price list.
  assert.deepEqual(
    checkCommands({ ...PUBLIC_TEST_GATEWAY, tools: [] }).map((c) => c.id),
    ["list"],
  );
  // A URL the shell would split is quoted whole.
  const odd = checkCommands({ ...MAINNET_GATEWAY, discoveryUrl: "https://gateway.example/x402.json?a=1&b=2" });
  assert.equal(odd[0]!.code, "curl -s 'https://gateway.example/x402.json?a=1&b=2'");
});

test("a tool's route is the resource its 402 names, with the name encoded", () => {
  assert.equal(toolRoute("get_cspr_market_data"), "/tools/get_cspr_market_data");
  assert.equal(toolRoute("a b/c"), "/tools/a%20b%2Fc");
});

test("the settle time is the range of our measured testnet payments, as /sell states it", () => {
  assert.deepEqual(SETTLE_SECONDS, { min: 4, max: 14 });
  const sell = readFileSync(new URL("./sell-content.ts", import.meta.url), "utf8");
  assert.ok(sell.includes(`${SETTLE_SECONDS.min} to ${SETTLE_SECONDS.max} s`));
});

test("the page's anchors are distinct, valid ids that do not collide with the network sections", () => {
  const anchors = [LIVE_CHECKS_ANCHOR, CHECK_YOURSELF_ANCHOR, PUBLIC_TEST_GATEWAY.id, "testnet", "mainnet"];
  assert.equal(new Set(anchors).size, anchors.length);
  for (const anchor of anchors) assert.match(anchor, /^[a-z][a-z0-9-]*$/);
});
