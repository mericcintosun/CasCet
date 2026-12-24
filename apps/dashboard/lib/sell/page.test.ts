import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { cliCommand } from "../connect/cli";
import { sell as enSell } from "../i18n/en/sell";
import { sell as trSell } from "../i18n/tr/sell";
import { common as enCommon } from "../i18n/en/common";
import { common as trCommon } from "../i18n/tr/common";
import { format, parseRich } from "../i18n/format";
import { SELL_FAQ_IDS, sellFaqAnchor, sellPageView } from "./page";
import { APPLY_ID, DIY_ID, EXAMPLE_PRICES } from "./content";
import { PARTNER_CONTACT, X_URL } from "../site/constants";

const root = new URL("../..", import.meta.url).pathname;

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

/** Every .tsx file under a folder. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

/** The strings the page shows before the setup form is opened: everything but sell.wizard. */
function visible(t: typeof enSell): string[] {
  const { wizard: _wizard, ...rest } = t;
  return strings(rest);
}

test("the English and Turkish /sell dictionaries have exactly the same keys", () => {
  assert.deepEqual(keys(trSell), keys(enSell));
});

test("the Turkish page uses the Turkish strings, and the English page the English ones", () => {
  const tr = sellPageView("tr");
  const en = sellPageView("en");
  assert.equal(tr.header.title, trSell.header.title);
  assert.equal(plain(tr.header.title), "Araçlarını yapay zekâ ajanlarına sat, çağrı başına ödeme al");
  assert.equal(en.header.title, enSell.header.title);
  // Owner decision of 2026-12-11: no status tag and no kicker on /sell.
  assert.ok(!("statusLine" in tr) && !("kicker" in tr.header) && !("kicker" in en.header));
  assert.equal(tr.steps.t, trSell.steps);
  assert.deepEqual(
    tr.faq.items.map((i) => i.q),
    SELL_FAQ_IDS.map((id) => trSell.faq.items[id].q),
  );
  assert.equal(tr.wizard, trSell.wizard);
  assert.equal(tr.apply.t, trSell.apply);
  assert.equal(tr.apply.becomePartner, trCommon.facts.becomePartner);
  assert.equal(tr.tokens.selfHosted, trCommon.facts.testToken);
  // Nothing English leaks into the Turkish view, apart from code, names and brand words.
  const enTexts = new Set(strings(en));
  for (const text of strings(tr)) {
    if (/^[\w./:#@?=$-]+$/.test(text)) continue;
    assert.ok(!enTexts.has(text), `the Turkish view shows the English "${text}"`);
  }
});

test("the page is simple: at most five short questions, three steps, three offer rows", () => {
  assert.ok(SELL_FAQ_IDS.length <= 5);
  assert.deepEqual([...SELL_FAQ_IDS], Object.keys(enSell.faq.items));
  for (const lang of ["en", "tr"] as const) {
    const { facts } = lang === "en" ? enCommon : trCommon;
    const items = new Map(sellPageView(lang).faq.items.map((i) => [i.id, i]));
    for (const item of items.values()) {
      assert.doesNotMatch(item.a, /\{\w+\}|</, `${lang} ${item.id}: plain text, every value filled in`);
      const sentences = item.a.split(/(?<=[.!?])\s+/).filter(Boolean).length;
      assert.ok(sentences <= 2, `${lang} ${item.id}: ${sentences} sentences`);
      assert.match(item.anchor, /^faq-[a-z]+(-[a-z]+)*$/);
    }
    assert.ok(items.get("cost")!.a.startsWith(facts.feeLine));
  }
  assert.equal(sellFaqAnchor("payWith"), "faq-pay-with");
  assert.equal(new Set(SELL_FAQ_IDS.map(sellFaqAnchor)).size, SELL_FAQ_IDS.length);
  assert.deepEqual(Object.keys(enSell.apply.offer), ["for", "get", "ask"]);
  assert.deepEqual(sellPageView("en").steps.prices, EXAMPLE_PRICES);
});

test("the visible strings carry no technical detail: no jargon, env names, commands, hashes or statistics", () => {
  const jargon = [/x402/i, /\bMCP\b/, /facilitator/i, /CEP-?\d/i, /EIP-?712/i, /\b402\b/, /payTo/, /settle/i, /gateway/i, /\bgas\b/i, /CASCET_/, /stdio/i, /\bWCSPR\b/, /config/i, /npx /, /\bhash\b/i, /median/i, /\d+(\.\d+)? ?s\b/];
  const jargonTr = [/ortanca/i, /kesinleş/i, /gateway/i];
  for (const text of visible(enSell)) for (const re of jargon) assert.doesNotMatch(text, re, text);
  for (const text of visible(trSell)) for (const re of [...jargon, ...jargonTr]) assert.doesNotMatch(text, re, text);
  // The one disclosure is labelled as the owner asked.
  assert.equal(enSell.diy.trigger, "Show setup details");
  assert.equal(trSell.diy.trigger, "Kurulum ayrıntılarını göster");
  // The folded form avoids protocol names too: it is sent with the page HTML.
  for (const text of [...strings(enSell.wizard), ...strings(trSell.wizard)]) {
    assert.doesNotMatch(text, /x402|facilitator|CEP-?\d|CASCET_/i, text);
  }
});

test("the page renders the anchors other pages and redirects link to, and one h1", () => {
  const view = sellPageView("en");
  assert.deepEqual(view.ids, { apply: APPLY_ID, diy: DIY_ID, how: "how-selling-works", faq: "faq" });
  const page = readFileSync(`${root}app/[lang]/sell/page.tsx`, "utf8");
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /export const revalidate = 120;/);
  for (const id of ["view.ids.how", "view.ids.apply", "view.ids.faq", "view.ids.diy"]) assert.ok(page.includes(`id={${id}}`), id);
  // Each section puts its id on its <section>; PageHeader renders the one h1.
  const files = sources(`${root}components/pages/sell`);
  for (const name of ["how-selling-works", "partner-sheet", "sell-faq", "do-it-yourself"]) {
    const source = readFileSync(files.find((f) => f.endsWith(`/${name}.tsx`))!, "utf8");
    assert.match(source, /<section id=\{id\}/, name);
  }
  const h1s = files.reduce((n, f) => n + (readFileSync(f, "utf8").match(/<h1\b/g) ?? []).length, 0);
  assert.equal(h1s, 0, "no section writes its own h1");
  assert.match(readFileSync(`${root}components/pages/sell/sell-header.tsx`, "utf8"), /<PageHeader\b/);
});

test("the partner button opens the one contact of lib/site/constants.ts", () => {
  assert.equal(sellPageView("en").apply.contactHref, PARTNER_CONTACT.href);
  // Owner decision of 2026-12-11: partners reach us on the one X account (lib/site/constants.ts holds it).
  assert.equal(PARTNER_CONTACT.href, X_URL);
  const sheet = readFileSync(`${root}components/pages/sell/partner-sheet.tsx`, "utf8");
  assert.match(sheet, /<SmartLink href=\{apply\.contactHref\}/);
});

test("the /sell strings keep the honesty rules", () => {
  const banned = [/mainnet is live/i, /live on mainnet/i, /not a demo/i, /stripe/i, /cascade/i, /first on casper/i, /commission/i, /take.?rate/i, /five minutes/i, /discord/i, /8dd4f1aa/i, /\bfree forever\b/i, /takes no fee/i, /audit/i, /\bsoon\b/i];
  const bannedTr = [/ücretsiz/i, /komisyon/i, /denetlendi/i, /ana ağda (canlı|yayında)/i, /demo değil/i, /beş dakika/i, /yakında/i];
  for (const text of strings(enSell)) for (const re of banned) assert.doesNotMatch(text, re, text);
  for (const text of strings(trSell)) for (const re of [...banned, ...bannedTr]) assert.doesNotMatch(text, re, text);
  // Owner decision of 2026-12-11: no dates and no old X handle; mainnet is "not open yet", never dated.
  for (const text of [...strings(enSell), ...strings(trSell)]) {
    assert.doesNotMatch(text, /\b20\d\d\b/, text);
    assert.doesNotMatch(text, /cascet_xyz|January|Ocak/i, text);
  }
  assert.match(enSell.faq.items.payWith.a, /Casper test network/);
  assert.match(enSell.faq.items.payWith.a, /mainnet is not open yet/);
  assert.match(trSell.faq.items.payWith.a, /ana ağ henüz açılmadı/);
  // The estimator says it is an estimate and that test-network payments have no value.
  assert.match(enSell.estimator.caption, /estimate/i);
  assert.match(enSell.estimator.caption, /no value/);
  assert.match(trSell.estimator.caption, /değeri yok/);
  // No command is typed in a dictionary: they come from cliCommand(), pinned to CLI_VERSION.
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

test("the folded setup form stays short and honest: no raw units, no version talk, the hosted path says how far it is tested", () => {
  for (const t of [enSell, trSell]) {
    const texts = strings(t.wizard);
    // Hints are one or two sentences; the long explanations of the old form are gone.
    for (const text of texts) assert.ok(plain(text).length <= 230, `${plain(text).length} characters: ${text}`);
    for (const text of texts) assert.doesNotMatch(text, /raw units|ham birim|deprecated|kullanımdan kaldırıldı|0\.1\.0|settle|kesinleş/i, text);
    // The price line under a tool is the token amount only.
    assert.deepEqual(t.wizard.tools.units.match(/\{\w+\}/g), ["{amount}", "{symbol}"]);
    // What the commands need, and where the test CSPR comes from.
    assert.match(t.wizard.run.getCasCet, /git, Node\.js 22 .*pnpm 10/);
    assert.match(t.wizard.run.fund, /testnet\.cspr\.live/);
  }
  // No customer of CasCet has used the hosted service yet: the form says so where that setup is chosen.
  assert.match(enSell.wizard.settle.hosted1, /So far CasCet has tried it only with its own test payments\.$/);
  assert.match(trSell.wizard.settle.hosted1, /CasCet bu servisi şimdiye kadar yalnızca kendi test ödemeleriyle denedi\.$/);
});
