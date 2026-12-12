import { test } from "node:test";
import assert from "node:assert/strict";
import { sell as enSell } from "../i18n/en/sell";
import { sell as trSell } from "../i18n/tr/sell";
import { BANNED_PHRASES, PARTNER_COUNT_TEXT } from "../site/constants";
import * as content from "./content";

const { APPLY_ID, DIY_ID, EXAMPLE_PRICE_USD, EXAMPLE_PRICES, FAQ_ID, HOW_ID, PARTNER_SEATS } = content;

/** Every string reachable from a module's exports (constants, arrays, objects). */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test("the example prices are two priced tools and one free tool, each named in both languages", () => {
  assert.equal(EXAMPLE_PRICES[0].usd, Number(EXAMPLE_PRICE_USD));
  assert.equal(EXAMPLE_PRICES.filter((p) => p.usd > 0).length, 2);
  assert.equal(EXAMPLE_PRICES.filter((p) => p.usd === 0).length, 1);
  for (const { tool } of EXAMPLE_PRICES) {
    assert.ok(enSell.steps.price.tools[tool], `en ${tool}`);
    assert.ok(trSell.steps.price.tools[tool], `tr ${tool}`);
  }
  assert.deepEqual(Object.keys(enSell.steps.price.tools).sort(), EXAMPLE_PRICES.map((p) => p.tool).sort());
});

test("the seats are the partner count of lib/site/constants.ts", () => {
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  assert.equal(PARTNER_SEATS, words[PARTNER_COUNT_TEXT.trim()]);
});

test("the anchors keep the page contract: partners go to #apply, the setup form is #do-it-yourself", () => {
  // The /build redirect to #do-it-yourself is pinned with the other redirects in lib/site/redirects.test.ts.
  assert.equal(APPLY_ID, "apply");
  assert.equal(DIY_ID, "do-it-yourself");
  assert.equal(HOW_ID, "how-selling-works");
  assert.equal(FAQ_ID, "faq");
});

test("no value of the module uses a banned phrase, a date or the old X handle", () => {
  const texts = strings(content);
  assert.ok(texts.length >= 5, "the scan found the values");
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    assert.doesNotMatch(text, /\b20\d\d\b/, text);
    assert.doesNotMatch(text, /cascet_xyz/i, text);
  }
});
