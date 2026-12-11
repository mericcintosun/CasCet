import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readGatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { FAQ_GLOSSARY, FAQ_IDS, HOME_IDS, MAX_AUTHORIZATION_MINUTES, homeView, localNumber, refusalOutput, tickerValue } from "./home-view";
import { GLOSSARY_KEYS } from "./glossary";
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
  assert.equal(en, "Refused at your limit of 1. Raise it to 12, ask again, and it pays.");
  assert.equal(tr, "Limitin 1 iken reddedilir. Limiti 12 yap, yeniden sor: bu kez öder.");
  const session = (lang: "en" | "tr") => homeView(lang, null).try.session.lines.map((line) => line.text);
  assert.ok(session("en").includes("✓ paid 5.85 test WCSPR, straight to the seller"));
  assert.ok(session("tr").includes("✓ 5,85 test WCSPR ödendi, doğrudan satıcıya"));
  assert.ok(session("en").includes("# your limit: 1 test WCSPR per call"));
  assert.equal(localNumber("tr", "$0.01 and 11.7"), "$0,01 and 11,7");
  assert.equal(localNumber("en", "11.7"), "11.7");
  assert.equal(MAX_AUTHORIZATION_MINUTES, 15);
  assert.match(homeView("en", null).limits.details.items[4]!, /more than 15 minutes/);
  assert.match(homeView("tr", null).limits.details.items[4]!, /15 dakikadan uzun/);
});

test("the flow diagram and the session quote the bridge's own refusal, the same in both languages", () => {
  const out = refusalOutput();
  const refusal = "✗ payment refused: price 5850000000 exceeds the per-call budget 1000000000";
  assert.equal(`${out.refused}${out.refusedDetail}`.replace(/\s+/g, " "), refusal);
  assert.equal(out.perCallRaw, "1000000000");
  assert.equal(out.sessionRaw, "60000000000");
  const program = (lang: "en" | "tr") =>
    homeView(lang, null)
      .try.session.lines.filter((line) => line.lang === undefined)
      .map((line) => line.text);
  assert.ok(program("en").includes(refusal));
  // Program text (commands, the 402, the refusal) is English in both languages; only notes and the question are not.
  assert.deepEqual(program("tr"), program("en"));
  for (const line of homeView("tr", null).try.session.lines) {
    if (line.lang !== undefined) assert.equal(line.lang, "tr", line.text);
  }
});

test("the steps under the session fill as it plays, and are complete before it starts", () => {
  const { lines, progress } = homeView("en", null).try.session;
  assert.equal(progress.length, lines.length);
  assert.deepEqual(progress.at(-1), [1, 1, 1]);
  assert.deepEqual(progress[0], [0.5, 0, 0]);
  for (const row of progress) {
    assert.equal(row.length, 3);
    // A later step is never ahead of an earlier one.
    for (let i = 1; i < row.length; i++) assert.ok(row[i]! <= row[i - 1]!, String(row));
  }
});

test("the price card lists the live prices per tool, and says so when they cannot be read", () => {
  const en = homeView("en", live()).try.card;
  assert.deepEqual(en.rows?.[0], {
    toolId: "get_cspr_market_data",
    description: enHome.try.card.tools.get_cspr_market_data,
    listed: true,
    usd: { value: 0.01, decimals: 2 },
    amount: { value: 5.85, decimals: 2 },
    token: "test WCSPR",
    note: null,
  });
  assert.match(en.asOf ?? "", /^Prices per call as of \d+ \w{3} 2026, \d\d:\d\d UTC, from/);
  const tr = homeView("tr", live()).try.card;
  assert.deepEqual(tr.rows?.[1], {
    toolId: "get_rwa_price",
    description: trHome.try.card.tools.get_rwa_price,
    listed: true,
    usd: { value: 0.02, decimals: 2 },
    amount: { value: 11.7, decimals: 1 },
    token: "test WCSPR",
    note: null,
  });
  assert.deepEqual(tickerValue("12"), { value: 12, decimals: 0 });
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
  // Testnet today, mainnet not live yet, and no date for it (owner decision of 2026-12-11).
  assert.match(homeView("en", null).faq.items[3]!.a, /mainnet is not live yet/);
  assert.match(homeView("tr", null).faq.items[3]!.a, /ana ağ henüz açılmadı/);
  for (const key of FAQ_GLOSSARY) assert.ok((GLOSSARY_KEYS as readonly string[]).includes(key), key);
});

test("the seller section starts the stepper from the live prices, or from the config example without them", () => {
  const en = homeView("en", live()).sellers;
  assert.deepEqual(en.price.tools[0], { toolId: "get_cspr_market_data", cents: 1, perUsd: "585", token: "test WCSPR", live: true });
  assert.equal(en.price.tools.length, 3);
  assert.deepEqual(homeView("tr", null).sellers.price.tools, [{ toolId: "search", cents: 2, perUsd: null, token: null, live: false }]);
  assert.equal(en.wrap.commandText, "npx @cascet/cli@0.1.1 wrap");
  assert.equal(en.wrap.perCall, "$0.02 a call");
  assert.equal(homeView("tr", null).sellers.wrap.perCall, "çağrı başına $0,02");
});

test("the settle times are the ones of our testnet payments, in whole seconds, in both languages", () => {
  const en = homeView("en", null).sellers.paid;
  assert.equal(en.stat, "4 to 14 s, median 11 s, across 27 of our testnet payments.");
  assert.equal(homeView("tr", null).sellers.paid.stat, "Test ağındaki 27 ödememizde 4 ile 14 sn arası, ortanca 11 sn.");
  assert.deepEqual(en.scale.ticks, [0, 5, 10, 15]);
  assert.equal(en.scale.median, 73.3);
});

test("the anchors other pages link to stay where they were", () => {
  assert.deepEqual(HOME_IDS, { limits: "limits", tryIt: "try-it", sellers: "for-sellers", faq: "faq" });
  assert.equal(FAQ_IDS.payWith, "faq-pay-with");
});

test("nothing the homepage shows uses a banned phrase, in either language", () => {
  for (const lang of ["en", "tr"] as const) {
    // "15 minutes" is the authorization limit, a fact; the bans target a set-up time claim ("5 minutes").
    const text = strings(homeView(lang, live())).join("\n").toLocaleLowerCase(lang).replaceAll("15 minutes", "").replaceAll("15 dakika", "");
    const lists = lang === "en" ? [BANNED.en] : [BANNED.en, BANNED.tr];
    for (const phrase of lists.flat()) assert.ok(!text.includes(phrase.toLocaleLowerCase(lang)), `${lang}: "${phrase}"`);
    for (const word of ["mainnet is live", "audit is planned", "stripe", "discord", "commission", "take-rate", "free", "2027", "first on casper", "not a demo"]) {
      assert.ok(!text.includes(word), `${lang}: "${word}"`);
    }
    // Nothing that looks like a transaction hash or an account key: no long hex runs.
    assert.doesNotMatch(strings(homeView(lang, live()).try.session).join("\n"), /[0-9a-f]{20,}/i);
  }
});
