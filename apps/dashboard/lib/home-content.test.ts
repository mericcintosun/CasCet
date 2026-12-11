import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLI_PACKAGE, CLI_VERSION } from "./connect-config";
import { formatUtcDate } from "./format-date";
import { formatUnits, readGatewayPrices } from "./gateway-prices";
import { CONNECT_PRESETS, OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY as GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";
import * as home from "./home-content";
import { BANNED_PHRASES, CSPRUSD_LINE, FEE_LINE, MAINNET_PLANNED_TEXT, SITE_ROUTES } from "./site";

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

test("under the example limits every tool is paid, and the refused price is refused", () => {
  const perCall = Number(home.EXAMPLE_LIMITS.perCall);
  assert.equal(prices.tools.length, GATEWAY.tools.length);
  for (const tool of prices.tools) assert.ok(Number(wcsprPrice(tool.toolId)) <= perCall, tool.toolId);
  assert.ok(Number(home.EXAMPLE_REFUSED_PRICE) > perCall);
  assert.ok(perCall <= Number(home.EXAMPLE_LIMITS.perSession));
});

test("the /connect preset refuses the first call, and its session limit is the example's", () => {
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.equal(home.PRESET_PER_CALL, "1");
  for (const tool of prices.tools) assert.ok(Number(wcsprPrice(tool.toolId)) > Number(home.PRESET_PER_CALL), tool.toolId);
  assert.equal(formatUnits(preset.maxSessionRaw, preset.decimals), home.EXAMPLE_LIMITS.perSession);
});

test("the refusal card shows the Try it example in raw units, with the bridge's own reason", () => {
  const tool = prices.tools.find((t) => t.toolId === home.EXAMPLE_TOOL.id);
  const price = tool?.prices.find((p) => p.asset === OFFICIAL_WCSPR["casper:casper-test"]);
  assert.equal(home.EXAMPLE_TOOL_PRICE_RAW, price?.amountRaw);
  assert.equal(formatUnits(home.EXAMPLE_TOOL_PRICE_RAW, 9), home.EXAMPLE_TOOL.price);
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.deepEqual(home.PRESET_LIMITS_RAW, { perCall: preset.maxPerCallRaw, perSession: preset.maxSessionRaw });
  assert.ok(BigInt(home.EXAMPLE_TOOL_PRICE_RAW) > BigInt(home.PRESET_LIMITS_RAW.perCall), "the example price is refused");
  // The card prints the bridge's reason for a price over the per-call limit.
  const policy = readFileSync(new URL("../../../packages/client/src/policy.ts", import.meta.url), "utf8");
  assert.ok(policy.includes("`price ${amount} exceeds the per-call budget ${this.maxPerCall}`"));
  const card = readFileSync(new URL("../components/landing/limits.tsx", import.meta.url), "utf8");
  assert.ok(card.includes("price {EXAMPLE_TOOL_PRICE_RAW} exceeds the per-call budget {PRESET_LIMITS_RAW.perCall}"));
});

test("Where CasCet stands has seven rows, each with a link to check it", () => {
  assert.equal(home.STATUS_ROWS.length, 7);
  assert.match(home.STATUS_REVIEWED_ON, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(home.STATUS_REVIEWED_ON)));
  // Written the one way the site writes dates ("11 Dec 2026"), never as the raw ISO string.
  assert.match(formatUtcDate(home.STATUS_REVIEWED_ON) ?? "", /^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
  const table = readFileSync(new URL("../components/landing/status-table.tsx", import.meta.url), "utf8");
  assert.ok(table.includes("formatUtcDate(STATUS_REVIEWED_ON)"));
  const faqIds = new Set(home.FAQ_ITEMS.map((item) => item.id));
  const routes: readonly string[] = SITE_ROUTES;
  for (const row of home.STATUS_ROWS) {
    assert.ok(row.what.trim() && row.today.trim(), row.what);
    assert.ok(row.checks.length > 0, `${row.what} has no check link`);
    for (const { text, href } of row.checks) {
      assert.ok(text.trim(), row.what);
      if (href.startsWith("#")) assert.ok(faqIds.has(href.slice(1)), href);
      else if (href.startsWith("/")) assert.ok(!href.startsWith("//") && routes.includes(new URL(href, "https://site.invalid").pathname), href);
      else assert.equal(new URL(href).protocol, "https:", href);
    }
  }
});

test("the gateway row matches the gateway's tools and its dollar prices", () => {
  const usd = prices.tools.map((t) => t.usd).filter((u): u is string => u !== null);
  usd.sort((a, b) => Number(a) - Number(b));
  const row = home.STATUS_ROWS.find((r) => r.what === "Public test gateway");
  assert.ok(row);
  assert.ok(row.today.includes(`${GATEWAY.tools.length} paid data tools at $${usd[0]} to $${usd[usd.length - 1]} a call`), row.today);
});

test("the packages row names the release every command pins, and the outside-use row claims no more than it links", () => {
  const today = (what: string) => home.STATUS_ROWS.find((r) => r.what === what)?.today ?? "";
  assert.equal(today("Packages"), `${CLI_PACKAGE} ${CLI_VERSION} on npm, published from GitHub Actions with provenance.`);
  // One linked transaction: no count of teams.
  assert.equal(today("Outside use"), "Paid calls tested on testnet with other Casper Forward teams.");
});

test("the audit wording is the same everywhere: internal reviews, no external audit, none is planned", () => {
  const today = (what: string) => home.STATUS_ROWS.find((r) => r.what === what)?.today ?? "";
  const answer = (id: string) => home.FAQ_ITEMS.find((item) => item.id === id)?.answer ?? "";
  assert.match(today("Security"), /^Internal reviews; no external audit, and none is planned\./);
  assert.match(answer("faq-audit"), /^No\. CasCet has had internal reviews only: no external audit has been done, and none is planned\./);
});

test("the mainnet, csprUSD and fee wording comes from lib/site.ts", () => {
  const today = (what: string) => home.STATUS_ROWS.find((r) => r.what === what)?.today ?? "";
  const answer = (id: string) => home.FAQ_ITEMS.find((item) => item.id === id)?.answer ?? "";
  assert.ok(today("Mainnet").startsWith(MAINNET_PLANNED_TEXT));
  assert.ok(today("Dollar stablecoin").endsWith(CSPRUSD_LINE));
  assert.ok(answer("faq-fee").endsWith(FEE_LINE));
  assert.ok(answer(home.FAQ_PAY_WITH_ID).includes(MAINNET_PLANNED_TEXT));
  assert.ok(answer(home.FAQ_PAY_WITH_ID).endsWith(CSPRUSD_LINE));
});

test("the FAQ has six questions with unique anchors", () => {
  assert.equal(home.FAQ_ITEMS.length, 6);
  const ids = home.FAQ_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of home.FAQ_ITEMS) {
    assert.match(item.id, /^faq-[a-z0-9-]+$/);
    assert.ok(item.question.endsWith("?") && item.answer.trim(), item.id);
  }
});

test("no homepage text uses a banned phrase or a timed claim", () => {
  const texts = strings(home);
  assert.ok(texts.length > 40, "the scan found the copy");
  for (const text of texts) {
    for (const phrase of [...BANNED_PHRASES, "audited by"]) {
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    }
    // "five minutes" waits for a timed run on a clean machine (B14).
    assert.doesNotMatch(text, /\b(five|5)[ -]minutes?\b/i);
  }
});
