import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_GATEWAY_PORT, cascetConfigSchema, usdPriceToTokenUnits } from "@cascet/core";
import { CLI_VERSION } from "./connect-config";
import { OFFICIAL_WCSPR } from "./gateways";
import { sell as enSell } from "./i18n/en/sell";
import { sell as trSell } from "./i18n/tr/sell";
import { BANNED_PHRASES, PARTNER_COUNT_TEXT } from "./site";
import * as content from "./sell-content";

const {
  APPLY_ID,
  DIY_ID,
  EXAMPLE_PRICE_USD,
  EXAMPLE_SERVER_NAME,
  EXAMPLE_TOOLS,
  FAQ_ID,
  GATEWAY_DEFAULT_PORT,
  GATEWAY_RECEIPTS_CODE_URL,
  HOW_ID,
  PARTNER_SEATS,
  PRICE_EXCERPT,
  SETTLE_TIMES,
  WRAP_COMMAND,
  WRAP_OUTPUT,
} = content;

const repo = new URL("../../..", import.meta.url).pathname;

/** Every string reachable from a module's exports (constants, arrays, objects). */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** A cascet.config.json around the excerpt: the official test Wrapped CSPR at the public test gateway's rate. */
function configWith(excerpt: string): unknown {
  const { pricing } = JSON.parse(`{${excerpt}}`) as { pricing: unknown };
  return {
    name: EXAMPLE_SERVER_NAME,
    upstream: { type: "stdio", command: "node", args: ["./server.js"] },
    network: "casper:casper-test",
    payTo: `00${"ab".repeat(32)}`,
    asset: {
      packageHash: `hash-${OFFICIAL_WCSPR["casper:casper-test"]}`,
      name: "Wrapped CSPR",
      symbol: "WCSPR",
      decimals: 9,
      tokensPerUsd: 585,
    },
    facilitator: { url: "https://x402-facilitator.cspr.cloud" },
    pricing,
  };
}

test("the config excerpt is six lines that price one tool at $0.02 a call and leave one free", () => {
  assert.equal(PRICE_EXCERPT.split("\n").length, 6);
  const { pricing } = JSON.parse(`{${PRICE_EXCERPT}}`) as { pricing: { tools: Record<string, { price: string }>; freeTools: string[] } };
  assert.deepEqual(pricing.tools, { [EXAMPLE_TOOLS.priced]: { price: `$${EXAMPLE_PRICE_USD}` } });
  assert.deepEqual(pricing.freeTools, [EXAMPLE_TOOLS.free]);
  assert.equal(EXAMPLE_PRICE_USD, "0.02");
});

test("the config excerpt parses with @cascet/core's gateway config schema", () => {
  const parsed = cascetConfigSchema.safeParse(configWith(PRICE_EXCERPT));
  assert.ok(parsed.success, JSON.stringify(parsed.error?.issues));
  assert.deepEqual(Object.keys(parsed.data.pricing.tools), [EXAMPLE_TOOLS.priced]);
  assert.deepEqual(parsed.data.pricing.freeTools, [EXAMPLE_TOOLS.free]);
  // At the public test gateway's 585 test WCSPR per dollar, $0.02 is 11.7 WCSPR, as on its own tools.
  assert.equal(usdPriceToTokenUnits(parsed.data.pricing.tools[EXAMPLE_TOOLS.priced]!.price, parsed.data.asset), 11_700_000_000n);
});

test("the schema check is real: a token price in the excerpt would not parse", () => {
  const parsed = cascetConfigSchema.safeParse(configWith(PRICE_EXCERPT.replace('"$0.02"', '"11.7 WCSPR"')));
  assert.equal(parsed.success, false);
});

test("the Wrap step runs the pinned CLI release", () => {
  assert.equal(WRAP_COMMAND, `npx @cascet/cli@${CLI_VERSION} wrap`);
  assert.equal(GATEWAY_DEFAULT_PORT, DEFAULT_GATEWAY_PORT);
});

test("the quoted gateway output is what the gateway prints for the example server", () => {
  // The two lines of packages/gateway/src/server.ts (startGateway) the page quotes; the v0.1.1 tag prints the same.
  const server = readFileSync(`${repo}packages/gateway/src/server.ts`, "utf8");
  assert.ok(server.includes("listening on ${url} ⛩️`"), "the listening line");
  assert.ok(server.includes("`    priced: ${"), "the priced line");
  assert.ok(server.includes("` | hidden (not priced, not in freeTools): ${table.hiddenToolNames.length}`"), "the hidden count");
  assert.deepEqual(WRAP_OUTPUT, [
    `CasCet gateway "${EXAMPLE_SERVER_NAME}" listening on http://127.0.0.1:${DEFAULT_GATEWAY_PORT}/mcp ⛩️`,
    `    priced: ${EXAMPLE_TOOLS.priced} | free: ${EXAMPLE_TOOLS.free} | hidden (not priced, not in freeTools): 1`,
  ]);
  // The hidden tool is neither priced nor free in the excerpt, so the gateway hides it.
  assert.ok(!PRICE_EXCERPT.includes(EXAMPLE_TOOLS.hidden));
});

test("the settle times are the measured range, and the FAQ says the same numbers", () => {
  const { minSeconds, medianSeconds, maxSeconds, payments } = SETTLE_TIMES;
  assert.ok(minSeconds < medianSeconds && medianSeconds < maxSeconds);
  assert.match(enSell.faq.items.speed.a, new RegExp(`${minSeconds} to ${maxSeconds} s, median ${medianSeconds} s, across ${payments} of our testnet payments`));
  assert.match(trSell.faq.items.speed.a, new RegExp(`${payments} ödememizde ${minSeconds} ile ${maxSeconds} saniye arası, ortanca ${medianSeconds} saniye`));
});

test("the seats are the partner count of lib/site.ts", () => {
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  assert.equal(PARTNER_SEATS, words[PARTNER_COUNT_TEXT.trim()]);
});

test("the receipts link points at the line of the pinned release", () => {
  assert.equal(GATEWAY_RECEIPTS_CODE_URL, `https://github.com/mericcintosun/CasCet/blob/v${CLI_VERSION}/packages/gateway/src/server.ts#L1176`);
});

test("the anchors keep the page contract: partners go to #apply, the setup form is #do-it-yourself", () => {
  // The /build redirect to #do-it-yourself is pinned with the other redirects in lib/redirects.test.ts.
  assert.equal(APPLY_ID, "apply");
  assert.equal(DIY_ID, "do-it-yourself");
  assert.equal(HOW_ID, "how-selling-works");
  assert.equal(FAQ_ID, "faq");
});

test("no value of the module uses a banned phrase, a date or the old X handle", () => {
  const texts = strings(content);
  assert.ok(texts.length >= 10, "the scan found the values");
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    assert.doesNotMatch(text, /\b20\d\d\b/, text);
    assert.doesNotMatch(text, /cascet_xyz/i, text);
  }
});
