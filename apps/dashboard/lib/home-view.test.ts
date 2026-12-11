import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { FAQ_IDS, MAX_AUTHORIZATION_MINUTES, homeView, localNumber, refusalOutput } from "./home-view";
import { BANNED } from "./i18n/banned";
import { home as enHome } from "./i18n/en/home";
import { home as trHome } from "./i18n/tr/home";
import { common as enCommon } from "./i18n/en/common";
import { common as trCommon } from "./i18n/tr/common";
import { parseRich } from "./i18n/format";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const live = () =>
  readGatewayPrices(
    PUBLIC_TEST_GATEWAY,
    fixture("public-test-gateway.x402.json"),
    fixture("public-test-gateway.pricing.json"),
    new Date("2026-12-11T12:00:00Z"),
  );

/** Every string of a value, deep. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}
/** The visible text of a dictionary string (markup removed). */
const plain = (s: string) => parseRich(s).map((p) => p.text).join("");

test("the Turkish page renders the Turkish strings, and the English page the English ones", () => {
  const en = homeView("en", live());
  const tr = homeView("tr", live());
  assert.equal(tr.lang, "tr");
  assert.equal(tr.hero.title, trHome.heading);
  assert.equal(tr.hero.lead, trHome.hero.lead);
  assert.equal(tr.hero.setLimits, trCommon.cta.setLimits);
  assert.equal(tr.how.steps[0]!.title, trHome.how.steps.limits.title);
  assert.equal(tr.limits.items[2]!.title, trHome.limits.items.perCall.title);
  assert.equal(tr.faq.items[0]!.q, trHome.faq.items.mcpX402.q);
  assert.equal(tr.closing.title, trHome.closing.title);
  assert.equal(en.hero.title, enHome.heading);

  // No English sentence leaks into the Turkish view: every English dictionary sentence of the home page and of
  // the shared facts is absent from it (product names and program output are not sentences of the dictionary).
  const trText = strings(tr).join("\n");
  for (const sentence of [...strings(enHome), ...strings(enCommon.facts)].map(plain)) {
    if (sentence.split(" ").length < 3) continue;
    assert.ok(!trText.includes(sentence), `English text on the Turkish page: "${sentence}"`);
  }
});

test("the first screen says what CasCet is and the main button, in both languages, with no status tag or note", () => {
  // Owner decision of 2026-12-11: the hero has no "Live on Casper testnet · Mainnet planned…" tag and no note
  // under its buttons ("Try it on Casper testnet first…"), in either language.
  for (const lang of ["en", "tr"] as const) {
    const hero = homeView(lang, null).hero as Record<string, unknown>;
    assert.ok(!("status" in hero) && !("note" in hero) && !("statusSr" in hero), `${lang} hero`);
  }
  assert.ok(!("note" in enHome.hero) && !("note" in trHome.hero));
  assert.ok(!("statusLine" in enCommon.facts) && !("statusLine" in trCommon.facts));
  assert.equal(plain(homeView("en", null).hero.title), "Let your AI agent pay, without losing control.");
  assert.match(homeView("en", null).hero.lead, /^CasCet is a spending limit for your AI agent/);
  assert.match(homeView("tr", null).hero.lead, /^CasCet, yapay zekâ ajanın için bir harcama limiti/);
  assert.equal(homeView("en", null).hero.setLimits, "Set your agent's limits");
});

test("the worked example fills the placeholders from lib, with a decimal comma in Turkish", () => {
  const en = homeView("en", null).try.steps[2]!.body;
  const tr = homeView("tr", null).try.steps[2]!.body;
  assert.match(en, /costs 5\.85 test WCSPR, more than your limit of 1,/);
  assert.match(en, /raise the per-call limit to 12,/);
  assert.match(tr, /Araç 5,85 test WCSPR istiyor, senin limitin ise 1\./);
  assert.equal(localNumber("tr", "$0.01 and 11.7"), "$0,01 and 11,7");
  assert.equal(localNumber("en", "11.7"), "11.7");
  assert.equal(MAX_AUTHORIZATION_MINUTES, 15);
  assert.match(homeView("en", null).limits.details.items[4]!, /more than 15 minutes/);
  assert.match(homeView("tr", null).limits.details.items[4]!, /15 dakikadan uzun/);
});

test("the refusal card quotes the bridge's own refusal, the same in both languages", () => {
  const out = refusalOutput();
  assert.equal(`${out.refused}${out.refusedDetail}`.replace(/\s+/g, " "), "✗ payment refused: price 5850000000 exceeds the per-call budget 1000000000");
  assert.equal(out.perCallRaw, "1000000000");
  assert.equal(out.sessionRaw, "60000000000");
  assert.deepEqual(homeView("tr", null).limits.refusal.output, homeView("en", null).limits.refusal.output);
  assert.equal(homeView("en", null).limits.refusal.commentRules, "# your rules (1000000000 = 1 test WCSPR)");
  assert.equal(homeView("tr", null).limits.refusal.commentAsk, "# get_cspr_market_data 5,85 test WCSPR istiyor");
  assert.match(homeView("en", null).limits.refusal.footnote, /CX402 \(CasCet test token\)/);
});

test("the price card lists the live prices per tool, and says so when they cannot be read", () => {
  const en = homeView("en", live()).try.card;
  assert.deepEqual(en.rows?.[0], { toolId: "get_cspr_market_data", main: "$0.01", sub: "5.85 test WCSPR", listed: true });
  assert.match(en.asOf ?? "", /^Prices per call as of \d+ \w{3} 2026, \d\d:\d\d UTC, from/);
  const tr = homeView("tr", live()).try.card;
  assert.deepEqual(tr.rows?.[1], { toolId: "get_rwa_price", main: "$0,02", sub: "11,7 test WCSPR", listed: true });
  assert.match(tr.asOf ?? "", /^Çağrı başına fiyatlar, \d+ (Kas|Ara) 2026, \d\d:\d\d UTC itibarıyla/);
  assert.equal(tr.subtitle, "Casper test ağı · değeri olmayan test token'larıyla ödenir");
  const none = homeView("en", null).try.card;
  assert.equal(none.rows, null);
  assert.equal(none.asOf, null);
});

test("the FAQ has six items with stable ids and the approved fee, security and csprUSD lines", () => {
  for (const lang of ["en", "tr"] as const) {
    const items = homeView(lang, null).faq.items;
    assert.deepEqual(
      items.map((i) => i.id),
      Object.values(FAQ_IDS),
    );
    const facts = (lang === "en" ? enCommon : trCommon).facts;
    assert.ok(items.find((i) => i.id === "faq-fee")!.a.endsWith(facts.feeLine));
    assert.ok(items.find((i) => i.id === "faq-audit")!.a.startsWith(`${facts.securityLine}.`));
    assert.ok(items.find((i) => i.id === "faq-pay-with")!.a.endsWith(facts.csprUsdLine));
    for (const item of items) assert.doesNotMatch(item.a, /\{\w+\}/);
  }
});

test("nothing the homepage shows uses a banned phrase, in either language", () => {
  for (const lang of ["en", "tr"] as const) {
    // "15 minutes" is the authorization limit, a fact; the bans target a set-up time claim ("5 minutes").
    const text = strings(homeView(lang, live())).join("\n").toLocaleLowerCase(lang).replaceAll("15 minutes", "").replaceAll("15 dakika", "");
    const lists = lang === "en" ? [BANNED.en] : [BANNED.en, BANNED.tr];
    for (const phrase of lists.flat()) assert.ok(!text.includes(phrase.toLocaleLowerCase(lang)), `${lang}: "${phrase}"`);
    for (const word of ["mainnet is live", "audit is planned", "stripe", "discord", "commission", "take-rate", "free"]) {
      assert.ok(!text.includes(word), `${lang}: "${word}"`);
    }
  }
});
