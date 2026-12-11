import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLI_VERSION, cliCommand } from "./connect-config";
import { sell as enSell } from "./i18n/en/sell";
import { sell as trSell } from "./i18n/tr/sell";
import { common as enCommon } from "./i18n/en/common";
import { common as trCommon } from "./i18n/tr/common";
import { format, parseRich } from "./i18n/format";
import { SELL_FAQ_IDS, SELL_FAQ_LINKS, sellPageView } from "./sell-page";
import { PRICE_EXCERPT, WRAP_COMMAND } from "./sell-content";
import { PARTNER_CONTACT, SECURITY_POLICY_URL } from "./site";

const root = new URL("..", import.meta.url).pathname;

/** Every key path of an object, sorted. */
function keys(value: unknown, path = ""): string[] {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.keys(value)
      .sort()
      .flatMap((k) => keys((value as Record<string, unknown>)[k], path ? `${path}.${k}` : k));
  }
  return [path];
}

/** Every string of a value. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** The plain text of a string with markup. */
const plain = (text: string) => parseRich(text).map((p) => p.text).join("");

test("the English and Turkish /sell dictionaries have exactly the same keys", () => {
  assert.deepEqual(keys(trSell), keys(enSell));
});

test("the Turkish page uses the Turkish strings, and the English page the English ones", () => {
  const tr = sellPageView("tr");
  const en = sellPageView("en");
  assert.equal(tr.header.title, trSell.header.title);
  assert.equal(tr.header.title, "Araçlarını yapay zekâ ajanlarına sat");
  assert.equal(en.header.title, enSell.header.title);
  // Owner decision of 2026-12-11: no status tag on /sell.
  assert.ok(!("statusLine" in tr) && !("statusLine" in en));
  assert.deepEqual(
    tr.steps.items.map((s) => s.title),
    [trSell.steps.wrap.title, trSell.steps.price.title, trSell.steps.paid.title],
  );
  assert.deepEqual(
    tr.faq.items.map((i) => i.q),
    SELL_FAQ_IDS.map((id) => trSell.faq.items[id].q),
  );
  assert.equal(tr.wizard, trSell.wizard);
  assert.equal(tr.apply, trSell.apply);
  assert.equal(tr.tokens.selfHosted, trCommon.facts.testToken);
  // Nothing English leaks into the Turkish view, apart from code, names and quoted program text.
  const enTexts = new Set(strings(en));
  for (const text of strings(tr)) {
    if (/^[\w./:#@?=-]+$/.test(text) || text === tr.steps.items[0]!.code!.text || text === PRICE_EXCERPT) continue;
    assert.ok(!enTexts.has(text), `the Turkish view shows the English "${text}"`);
  }
});

test("the FAQ follows the deck's order, fills every placeholder and uses the approved lines", () => {
  assert.deepEqual([...SELL_FAQ_IDS], Object.keys(enSell.faq.items));
  for (const lang of ["en", "tr"] as const) {
    const { facts } = (lang === "en" ? enCommon : trCommon);
    const items = new Map(sellPageView(lang).faq.items.map((i) => [i.id, i]));
    for (const item of items.values()) {
      assert.doesNotMatch(item.a, /\{\w+\}/, `${lang} ${item.id}`);
      assert.doesNotThrow(() => parseRich(item.a));
      assert.equal(item.a.includes("<link>"), item.href !== null, `${lang} ${item.id}: a link needs an href`);
    }
    assert.ok(items.get("payWith")!.a.endsWith(facts.csprUsdLine));
    assert.ok(items.get("cost")!.a.startsWith(facts.feeLine));
    assert.ok(items.get("audit")!.a.startsWith(`${facts.securityLine}.`));
    assert.match(items.get("sales")!.a, new RegExp(`@cascet/cli ${CLI_VERSION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  }
  assert.equal(SELL_FAQ_LINKS.audit, SECURITY_POLICY_URL);
});

test("the three steps show the pinned wrap command and the config excerpt", () => {
  const [wrap, price, paid] = sellPageView("en").steps.items;
  assert.equal(wrap!.code!.text, WRAP_COMMAND);
  assert.equal(WRAP_COMMAND, `npx @cascet/cli@${CLI_VERSION} wrap`);
  assert.equal(price!.code!.text, PRICE_EXCERPT);
  assert.equal(paid!.code, null);
});

test("the page renders the anchors other pages and redirects link to", () => {
  const view = sellPageView("en");
  assert.equal(view.applyId, "apply");
  assert.equal(view.diyId, "do-it-yourself");
  const page = readFileSync(`${root}app/[lang]/sell/page.tsx`, "utf8");
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /export const revalidate = 120;/);
  assert.match(page, /id="how-selling-works"/);
  assert.match(page, /id="faq"/);
  assert.equal((page.match(/<h1\b/g) ?? []).length, 1, "exactly one h1");
  const band = readFileSync(`${root}components/pages/sell/apply-band.tsx`, "utf8");
  assert.match(band, /id=\{APPLY_ID\}/);
  assert.match(band, /PARTNER_CONTACT\.href/);
  assert.equal(PARTNER_CONTACT.href, "https://x.com/cascet_xyz");
});

test("the /sell strings keep the honesty rules", () => {
  const banned = [/mainnet is live/i, /live on mainnet/i, /not a demo/i, /stripe/i, /cascade/i, /first on casper/i, /commission/i, /take.?rate/i, /five minutes/i, /discord/i, /8dd4f1aa/i, /\bfree forever\b/i, /takes no fee/i, /external audit/i];
  const bannedTr = [/ücretsiz/i, /komisyon/i, /denetlendi/i, /ana ağda (canlı|yayında)/i, /demo değil/i, /beş dakika/i];
  for (const text of strings(enSell)) for (const re of banned) assert.doesNotMatch(text, re, text);
  for (const text of strings(trSell)) for (const re of [...banned, ...bannedTr]) assert.doesNotMatch(text, re, text);
  // Mainnet only ever as planned for January 2027.
  assert.match(plain(enSell.faq.items.payWith.a), /mainnet, planned for January 2027/);
  assert.match(plain(trSell.faq.items.payWith.a), /Ocak 2027'de planlanan ana ağ/);
  // No command is typed in a dictionary: they come from cliCommand(), pinned to 0.1.1.
  for (const text of [...strings(enSell), ...strings(trSell)]) assert.doesNotMatch(text, /npx |@cascet\/cli@/, text);
});

test("the payTo hint takes a command with angle brackets: the markup is parsed before the values are filled in", () => {
  const command = cliCommand("account-hash <public-key>");
  for (const t of [enSell, trSell]) {
    // Filling first would read <public-key> as markup (components/i18n/rich-format.tsx parses first).
    assert.throws(() => parseRich(format(t.wizard.payment.payToHint, { command })));
    const parts = parseRich(t.wizard.payment.payToHint).map((p) => ({ ...p, text: format(p.text, { command }) }));
    assert.ok(parts.some((p) => p.tag === "code" && p.text === command));
  }
});
