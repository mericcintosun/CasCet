import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { CLI_VERSION, cliCommand } from "./connect-config";
import { readGatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { sell as enSell } from "./i18n/en/sell";
import { sell as trSell } from "./i18n/tr/sell";
import { common as enCommon } from "./i18n/en/common";
import { common as trCommon } from "./i18n/tr/common";
import { format, parseRich } from "./i18n/format";
import { EXAMPLE_TOKENS_PER_USD, SELL_FAQ_IDS, SELL_FAQ_LINKS, priceConversion, sellFaqAnchor, sellPageView } from "./sell-page";
import { APPLY_ID, DIY_ID, PRICE_EXCERPT, WRAP_COMMAND, WRAP_OUTPUT } from "./sell-content";
import { PARTNER_CONTACT, SECURITY_POLICY_URL, X_URL } from "./site";

const root = new URL("..", import.meta.url).pathname;

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const live = () =>
  readGatewayPrices(PUBLIC_TEST_GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"))!;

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

test("the English and Turkish /sell dictionaries have exactly the same keys", () => {
  assert.deepEqual(keys(trSell), keys(enSell));
});

test("the Turkish page uses the Turkish strings, and the English page the English ones", () => {
  const tr = sellPageView("tr", live());
  const en = sellPageView("en", live());
  assert.equal(tr.header.title, trSell.header.title);
  assert.equal(plain(tr.header.title), "Araçlarını yapay zekâ ajanlarına sat, çağrı başına ödeme al");
  assert.equal(en.header.title, enSell.header.title);
  // Owner decision of 2026-12-11: no status tag on /sell.
  assert.ok(!("statusLine" in tr) && !("statusLine" in en));
  assert.equal(tr.steps.t, trSell.steps);
  assert.deepEqual(
    tr.faq.items.map((i) => i.q),
    SELL_FAQ_IDS.map((id) => trSell.faq.items[id].q),
  );
  assert.equal(tr.wizard, trSell.wizard);
  assert.equal(tr.apply.t, trSell.apply);
  assert.equal(tr.apply.becomePartner, trCommon.facts.becomePartner);
  assert.equal(tr.tokens.selfHosted, trCommon.facts.testToken);
  // Nothing English leaks into the Turkish view, apart from code, names and quoted program text.
  const program = new Set([WRAP_COMMAND, PRICE_EXCERPT, ...WRAP_OUTPUT]);
  const enTexts = new Set(strings(en));
  for (const text of strings(tr)) {
    if (/^[\w./:#@?=$-]+$/.test(text) || program.has(text) || text === "test WCSPR") continue;
    assert.ok(!enTexts.has(text), `the Turkish view shows the English "${text}"`);
  }
});

test("the FAQ follows the deck's order, fills every placeholder, uses the approved lines and has an anchor per answer", () => {
  assert.deepEqual([...SELL_FAQ_IDS], Object.keys(enSell.faq.items));
  for (const lang of ["en", "tr"] as const) {
    const { facts } = lang === "en" ? enCommon : trCommon;
    const items = new Map(sellPageView(lang).faq.items.map((i) => [i.id, i]));
    for (const item of items.values()) {
      assert.doesNotMatch(item.a, /\{\w+\}/, `${lang} ${item.id}`);
      assert.doesNotThrow(() => parseRich(item.a));
      assert.equal(item.a.includes("<link>"), item.href !== null, `${lang} ${item.id}: a link needs an href`);
      assert.match(item.anchor, /^faq-[a-z]+(-[a-z]+)*$/);
    }
    assert.ok(items.get("payWith")!.a.endsWith(facts.csprUsdLine));
    assert.ok(items.get("cost")!.a.startsWith(facts.feeLine));
    assert.ok(items.get("audit")!.a.startsWith(`${facts.securityLine}.`));
    assert.match(items.get("sales")!.a, new RegExp(`@cascet/cli ${CLI_VERSION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  }
  assert.equal(sellFaqAnchor("payWith"), "faq-pay-with");
  assert.equal(sellFaqAnchor("apiKey"), "faq-api-key");
  assert.equal(new Set(SELL_FAQ_IDS.map(sellFaqAnchor)).size, SELL_FAQ_IDS.length);
  assert.equal(SELL_FAQ_LINKS.audit, SECURITY_POLICY_URL);
});

test("the steps show the pinned wrap command, its output and the config excerpt", () => {
  const { steps } = sellPageView("en");
  assert.equal(steps.wrap.command, WRAP_COMMAND);
  assert.equal(WRAP_COMMAND, `npx @cascet/cli@${CLI_VERSION} wrap`);
  assert.deepEqual(steps.wrap.output, WRAP_OUTPUT);
  assert.equal(steps.price.excerpt, PRICE_EXCERPT);
});

test("the Price step converts $0.02 at the public test gateway's live rate, or says the rate is an example", () => {
  assert.deepEqual(priceConversion(live()), {
    usd: "$0.02",
    amount: 11.7,
    amountDigits: 1,
    rate: 585,
    rateDigits: 0,
    token: "test WCSPR",
    live: true,
  });
  const fallback = priceConversion(null);
  assert.equal(fallback.live, false);
  assert.equal(fallback.token, null);
  assert.equal(fallback.rate, Number(EXAMPLE_TOKENS_PER_USD));
  assert.equal(fallback.amount, 11.7);
  // Both rate lines name their source.
  assert.match(format(enSell.steps.price.rateLive, { rate: "585", token: "test WCSPR" }), /public test gateway's rate/);
  assert.match(enSell.steps.price.rateExample, /example rate/);
});

test("the estimator offers the public test gateway's dollar prices, and nothing when they cannot be read", () => {
  assert.deepEqual(sellPageView("en", live()).estimator.livePrices, [0.01, 0.02]);
  assert.equal(sellPageView("en", null).estimator.livePrices, null);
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

test("the partner button opens the one contact of lib/site.ts", () => {
  assert.equal(sellPageView("en").apply.contactHref, PARTNER_CONTACT.href);
  // Owner decision of 2026-12-11: partners reach us on the one X account (lib/site.ts holds it).
  assert.equal(PARTNER_CONTACT.href, X_URL);
  const sheet = readFileSync(`${root}components/pages/sell/partner-sheet.tsx`, "utf8");
  assert.match(sheet, /<SmartLink href=\{apply\.contactHref\}/);
});

test("the /sell strings keep the honesty rules", () => {
  const banned = [/mainnet is live/i, /live on mainnet/i, /not a demo/i, /stripe/i, /cascade/i, /first on casper/i, /commission/i, /take.?rate/i, /five minutes/i, /discord/i, /8dd4f1aa/i, /\bfree forever\b/i, /takes no fee/i, /external audit/i];
  const bannedTr = [/ücretsiz/i, /komisyon/i, /denetlendi/i, /ana ağda (canlı|yayında)/i, /demo değil/i, /beş dakika/i];
  for (const text of strings(enSell)) for (const re of banned) assert.doesNotMatch(text, re, text);
  for (const text of strings(trSell)) for (const re of [...banned, ...bannedTr]) assert.doesNotMatch(text, re, text);
  // Owner decision of 2026-12-11: no dates and no old X handle; mainnet is "not live yet", never dated.
  for (const text of [...strings(enSell), ...strings(trSell)]) {
    assert.doesNotMatch(text, /\b20\d\d\b/, text);
    assert.doesNotMatch(text, /cascet_xyz/i, text);
  }
  assert.match(plain(enSell.faq.items.payWith.a), /Mainnet is not live yet/);
  assert.match(plain(trSell.faq.items.payWith.a), /Ana ağ henüz açılmadı/);
  // The estimator says it is an estimate and that testnet tokens have no value.
  assert.match(enSell.estimator.caption, /estimate/i);
  assert.match(enSell.estimator.caption, /no value/);
  assert.match(trSell.estimator.caption, /değeri olmayan/);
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
