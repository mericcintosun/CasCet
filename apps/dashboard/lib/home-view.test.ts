import { test } from "node:test";
import assert from "node:assert/strict";
import { FAQ_IDS, HOME_IDS, homeView, refusalOutput } from "./home-view";
import { BANNED } from "./i18n/banned";
import { home as enHome } from "./i18n/en/home";
import { home as trHome } from "./i18n/tr/home";
import { playground as enPlayground } from "./i18n/en/playground";
import { playground as trPlayground } from "./i18n/tr/playground";
import { common as enCommon } from "./i18n/en/common";
import { common as trCommon } from "./i18n/tr/common";
import { parseRich } from "./i18n/format";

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
  const en = homeView("en");
  const tr = homeView("tr");
  assert.equal(tr.lang, "tr");
  assert.equal(tr.hero.title, trHome.heading);
  assert.equal(tr.hero.lead, trHome.hero.lead);
  assert.equal(tr.hero.setLimits, trCommon.cta.setLimits);
  assert.equal(tr.how.steps[0]!.title, trHome.how.steps.limits.title);
  assert.equal(tr.limits.items[2]!.title, trHome.limits.items.perCall.title);
  assert.equal(tr.faq.items[0]!.q, trHome.faq.items.spendMore.q);
  assert.equal(tr.closing.title, trHome.closing.title);
  assert.equal(en.hero.title, enHome.heading);

  // No English sentence leaks into the Turkish view.
  const trText = strings(tr).join("\n");
  for (const sentence of strings(enHome).map(plain)) {
    if (sentence.split(" ").length < 3) continue;
    assert.ok(!trText.includes(sentence), `English text on the Turkish page: "${sentence}"`);
  }
});

test("the first screen says what CasCet is and the main button, in both languages, with no status tag or note", () => {
  // Owner decision of 2026-12-11: no status tag and no note under the hero's buttons, in either language.
  for (const lang of ["en", "tr"] as const) {
    const hero = homeView(lang).hero as Record<string, unknown>;
    assert.ok(!("status" in hero) && !("note" in hero) && !("statusSr" in hero), `${lang} hero`);
  }
  assert.ok(!("note" in enHome.hero) && !("note" in trHome.hero));
  assert.ok(!("statusLine" in enCommon.facts) && !("statusLine" in trCommon.facts));
  assert.equal(plain(homeView("en").hero.title), "Let your AI agent pay, without losing control.");
  assert.equal(plain(homeView("tr").hero.title), "Yapay zekâ ajanın ödeme yapsın, kontrol sende kalsın.");
  assert.equal(homeView("en").hero.setLimits, "Set your agent's limits");
});

test("the limits playground uses the owner's plain names and plain outcomes", () => {
  assert.deepEqual(
    homeView("en").limits.items.map((i) => i.title),
    ["Who it can pay", "Which token", "Most per call", "Most per session"],
  );
  assert.deepEqual(
    homeView("tr").limits.items.map((i) => i.title),
    ["Kime ödeyebilir", "Hangi token", "Çağrı başına en fazla", "Oturum başına en fazla"],
  );
  assert.equal(enPlayground.session.blocked.perCall, "Blocked: over your per-call limit");
  assert.equal(enPlayground.session.paid, "Paid {price}");
  assert.equal(trPlayground.session.blocked.perCall, "Engellendi: çağrı başına limitini aşıyor");
});

test("the flow diagram receives the bridge's own refusal, English byte for byte", () => {
  const out = refusalOutput();
  assert.equal(`${out.refused}${out.refusedDetail}`.replace(/\s+/g, " "), "✗ payment refused: price 5850000000 exceeds the per-call budget 1000000000");
  assert.equal(out.perCallRaw, "1000000000");
  assert.equal(out.sessionRaw, "60000000000");
});

test("the FAQ has at most five short items with stable ids, and stays honest about the test network", () => {
  for (const lang of ["en", "tr"] as const) {
    const items = homeView(lang).faq.items;
    assert.ok(items.length <= 5);
    assert.deepEqual(
      items.map((i) => i.id),
      Object.values(FAQ_IDS),
    );
    for (const item of items) {
      assert.doesNotMatch(item.a, /\{\w+\}/);
      // One or two sentences per answer.
      assert.ok(item.a.split(/[.!?](\s|$)/).filter((s) => s.trim().length > 1).length <= 2, `${lang}: ${item.a}`);
    }
  }
  const payWith = (lang: "en" | "tr") => homeView(lang).faq.items.find((i) => i.id === "faq-pay-with")!.a;
  assert.match(payWith("en"), /mainnet is not open yet/);
  assert.match(payWith("tr"), /ana ağ da henüz açılmadı/);
});

test("the anchors other pages link to stay where they were", () => {
  assert.deepEqual(HOME_IDS, { limits: "limits", tryIt: "try-it", sellers: "for-sellers", faq: "faq" });
  assert.equal(FAQ_IDS.payWith, "faq-pay-with");
});

test("nothing the homepage shows uses a banned phrase or a technical detail, in either language", () => {
  for (const lang of ["en", "tr"] as const) {
    // The visible strings: the home and playground dictionaries, and the shared lines the view adds (not ids).
    const v = homeView(lang);
    const shared = [v.hero.setLimits, v.hero.cohort, v.hero.buildathon, v.sellers.partners.cta, v.sellers.partners.replyTime];
    const dicts = lang === "en" ? [enHome, enPlayground] : [trHome, trPlayground];
    const text = [...strings(dicts), ...shared].join("\n").toLocaleLowerCase(lang);
    const lists = lang === "en" ? [BANNED.en] : [BANNED.en, BANNED.tr];
    for (const phrase of lists.flat()) assert.ok(!text.includes(phrase.toLocaleLowerCase(lang)), `${lang}: "${phrase}"`);
    for (const word of ["mainnet is live", "audit", "stripe", "discord", "commission", "take-rate", "free", "2027", "first on casper", "not a demo", "soon"]) {
      assert.ok(!text.includes(word), `${lang}: "${word}"`);
    }
    // Owner rule of 2026-12-11: no env names, protocol jargon or raw units on the page.
    for (const word of ["cascet_", "x402", "mcp", "facilitator", "cep-18", "eip-712", "402", "payto", "settlement", "gas", "january", "ocak"]) {
      assert.ok(!text.includes(word), `${lang}: "${word}"`);
    }
    assert.doesNotMatch(text, /\d{7,}/, `${lang}: a raw token amount`);
  }
});
