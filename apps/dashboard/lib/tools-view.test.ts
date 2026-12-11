import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { readGatewayPrices, type ToolPrice } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS, type Gateway } from "./gateways";
import { BANNED_PHRASES, BANNED_PHRASES_TR } from "./site";
import { CHECK_IDS, CHECK_INFO, FEE_PAYER_DOWN_MOTES, FEE_PAYER_UP_MOTES, formatCspr } from "./status";
import { getDictionary } from "./i18n/dictionaries";
import { tools as en } from "./i18n/en/tools";
import { tools as tr } from "./i18n/tr/tools";
import { checkCommands } from "./tools-page";
import {
  asOfText,
  checkRows,
  checksNotesText,
  checksSummaryText,
  gatewayName,
  localAmount,
  localPrice,
  localPriceText,
  networkHeadingText,
  paymentNoteText,
  toolDescription,
} from "./tools-view";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const LIVE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T12:00:00Z"),
);

const MAINNET_GATEWAY: Gateway = {
  ...PUBLIC_TEST_GATEWAY,
  id: "example-mainnet",
  name: "Example gateway",
  network: "casper:casper",
  assets: [{ hash: OFFICIAL_WCSPR["casper:casper"], label: TOKEN_LABELS.wcsprMainnet, symbol: "WCSPR", decimals: 9, issuer: "official" }],
};

const FEE = { facilitator: PUBLIC_TEST_GATEWAY.feePayer.facilitator, upCspr: formatCspr(FEE_PAYER_UP_MOTES), downCspr: formatCspr(FEE_PAYER_DOWN_MOTES) };

/** Every string leaf of an object, with its path. */
function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}

test("the tools dictionaries have exactly the same keys in English and Turkish", () => {
  assert.deepEqual(
    leaves(tr).map(([path]) => path).sort(),
    leaves(en).map(([path]) => path).sort(),
  );
  // Every registry gateway and tool has a name and a description in both languages.
  for (const dict of [en, tr]) {
    assert.ok(Object.hasOwn(dict.gatewayNames, PUBLIC_TEST_GATEWAY.id));
    for (const tool of PUBLIC_TEST_GATEWAY.tools) assert.ok(toolDescription(tool.id, dict), tool.id);
  }
  // The English descriptions are the registry's reviewed lines.
  for (const tool of PUBLIC_TEST_GATEWAY.tools) assert.equal(toolDescription(tool.id, en), tool.description);
  assert.equal(gatewayName(PUBLIC_TEST_GATEWAY, en), PUBLIC_TEST_GATEWAY.name);
});

test("the Turkish page reads the Turkish strings", () => {
  const t = getDictionary("tr").tools;
  assert.equal(t, tr);
  assert.equal(getDictionary("en").tools, en);
  assert.equal(networkHeadingText("casper:casper-test", t), "Casper test ağı · değeri olmayan test token'ları");
  assert.equal(networkHeadingText("casper:casper", t), "Casper ana ağı · Ocak 2027'de planlanıyor");
  assert.equal(
    paymentNoteText(PUBLIC_TEST_GATEWAY, t),
    "Ödeme: Wrapped CSPR (resmî, test ağı) veya CX402 (CasCet test token'ı). Bunlar değeri olmayan test token'larıdır.",
  );
  assert.equal(gatewayName(PUBLIC_TEST_GATEWAY, t), "CasCet herkese açık test gateway'i");
  assert.equal(toolDescription("get_defi_yields", t), "Casper'daki getiriler: yerel staking ve likit staking (stCSPR)");
  assert.equal(asOfText(null, t, "tr"), tr.card.unread);
  assert.match(asOfText(LIVE_PRICES, t, "tr"), /^Fiyatlar gateway'in kendi listesinden, \d{1,2} \S{3} \d{4}, \d\d:\d\d UTC itibarıyla\.$/);
  assert.deepEqual(checksNotesText(t.checks.notes, 30_000, 60_000), [
    "Kontroller bu siteden en fazla 30 saniyede bir çalışır. Bu panel açık kaldığı sürece dakikada bir yeniden sorar.",
    tr.checks.notes.noHistory,
    tr.checks.notes.noPayment,
  ]);
  const rows = checkRows(CHECK_IDS, t, CHECK_INFO, FEE);
  assert.deepEqual(
    rows.map((r) => r.label),
    ["Ücretli araç listesi", "MCP adresi", "Ödeme duvarı", "Araç sunucusu", "Ağ ücretini ödeyen hesap"],
  );
  assert.match(rows[4]!.meaning, /CasCet'in kendi çalıştırdığı facilitator/);
});

test("the page file renders from the dictionary of its language", () => {
  const page = readFileSync(new URL("../app/[lang]/tools/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const lang = await readLang\(params\);/);
  assert.match(page, /getDictionary\(lang\)/);
  assert.match(page, /pageMetadata\(\{ lang, path: "\/tools",/);
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /export const revalidate = 120;/);
  // No English or Turkish copy typed into the page or its components.
  const dir = new URL("../components/pages/tools/", import.meta.url);
  for (const file of ["page", ...readdirSync(dir)]) {
    const source = file === "page" ? page : readFileSync(new URL(file, dir), "utf8");
    for (const [, text] of leaves({ en, tr })) {
      if (text.length > 12) assert.ok(!source.includes(text), `${file} types "${text}"`);
    }
  }
});

test("the card keeps the anchor the /status redirect and the docs link to", () => {
  assert.equal(PUBLIC_TEST_GATEWAY.id, "public-test-gateway");
  const card = readFileSync(new URL("../components/pages/tools/gateway-card.tsx", import.meta.url), "utf8");
  assert.match(card, /id=\{gateway\.id\}/);
});

test("the section headings name the network and say mainnet is planned, never open", () => {
  assert.equal(networkHeadingText("casper:casper-test", en), "Casper testnet · test tokens with no value");
  assert.equal(networkHeadingText("casper:casper", en), "Casper mainnet · planned for January 2027");
});

test("prices read the same in English and use a decimal comma in Turkish", () => {
  assert.ok(LIVE_PRICES);
  const line = (lang: "en" | "tr") =>
    PUBLIC_TEST_GATEWAY.tools.map((tool) =>
      localPriceText(localPrice(LIVE_PRICES.tools.find((p) => p.toolId === tool.id), true, (lang === "en" ? en : tr).card, lang), (lang === "en" ? en : tr).card),
    );
  assert.deepEqual(line("en"), ["$0.01 · 5.85 WCSPR or 0.5 CX402", "$0.02 · 11.7 WCSPR or 1 CX402", "$0.02 · 11.7 WCSPR or 1 CX402"]);
  assert.deepEqual(line("tr"), ["$0,01 · 5,85 WCSPR veya 0,5 CX402", "$0,02 · 11,7 WCSPR veya 1 CX402", "$0,02 · 11,7 WCSPR veya 1 CX402"]);
  assert.equal(localAmount("10", "tr"), "10");
});

test("a price that cannot be shown says so in the page's language", () => {
  const listed: ToolPrice = LIVE_PRICES!.tools[0]!;
  for (const [dict, lang] of [[en, "en"], [tr, "tr"]] as const) {
    assert.equal(localPriceText(localPrice(listed, false, dict.card, lang), dict.card), dict.card.unavailable);
    assert.equal(localPriceText(localPrice(undefined, true, dict.card, lang), dict.card), dict.card.unavailable);
    assert.equal(localPriceText(localPrice({ ...listed, listed: false, usd: null, prices: [] }, true, dict.card, lang), dict.card), dict.card.notOffered);
  }
});

test("payment notes name only the official token as Wrapped CSPR and CX402 as the CasCet test token", () => {
  assert.equal(
    paymentNoteText(PUBLIC_TEST_GATEWAY, en),
    "Paid in Wrapped CSPR (official, testnet) or CX402 (CasCet test token): test tokens with no value.",
  );
  assert.equal(paymentNoteText(MAINNET_GATEWAY, en), "Paid in Wrapped CSPR (official).");
  assert.equal(asOfText(LIVE_PRICES, en, "en").startsWith("Prices from the gateway's own list, as of "), true);
});

test("the checks summary is one plain sentence in each language", () => {
  const s = (lang: "en" | "tr", states: ("up" | "down" | "degraded" | "skipped")[]) =>
    checksSummaryText(
      states.map((state) => ({ state })),
      (lang === "en" ? en : tr).checks.summary,
    );
  assert.equal(s("en", []), "No check results yet.");
  assert.equal(s("en", ["up", "up", "up", "up", "up"]), "All 5 checks pass.");
  assert.equal(s("en", ["up", "up", "up", "down", "skipped"]), "3 of 5 checks pass, 1 fails, 1 not checked.");
  assert.equal(s("en", ["up", "down", "down", "degraded", "up"]), "2 of 5 checks pass, 2 fail, 1 with a warning.");
  assert.equal(s("tr", ["up", "up", "up", "up", "up"]), "5 kontrolün hepsi geçti.");
  assert.equal(s("tr", ["up", "up", "up", "down", "skipped"]), "5 kontrolden 3 tanesi geçti, 1 başarısız, 1 kontrol edilmedi.");
});

test("the five checks include the fee payer, with its thresholds and facilitator filled in", () => {
  const rows = checkRows(CHECK_IDS, en, CHECK_INFO, FEE);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["discovery", "mcp", "paywall", "upstream", "feePayer"],
  );
  assert.equal(
    rows[4]!.meaning,
    `Payments can settle: the account that pays their network fees holds at least ${FEE.upCspr} CSPR. It belongs to CasCet's self-hosted facilitator, which settles this gateway's payments. Under ${FEE.downCspr} CSPR, the check fails.`,
  );
  // The request column is program text, the same in both languages.
  assert.deepEqual(
    checkRows(CHECK_IDS, tr, CHECK_INFO, FEE).map((r) => r.request),
    rows.map((r) => r.request),
  );
});

test("the check-yourself commands are never translated", () => {
  const commands = checkCommands(PUBLIC_TEST_GATEWAY);
  assert.equal(commands.length, 2);
  assert.equal(commands[0]!.code, "curl -s https://cascet.mericcintosun.com/.well-known/x402.json");
});

test("no /tools string uses a banned phrase in either language", () => {
  for (const [path, text] of leaves(en)) {
    for (const phrase of BANNED_PHRASES) assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `en ${path} contains "${phrase}"`);
  }
  for (const [path, text] of leaves(tr)) {
    const lower = text.toLocaleLowerCase("tr");
    for (const phrase of [...BANNED_PHRASES, ...BANNED_PHRASES_TR, "ücretsiz", "komisyon"]) {
      assert.ok(!lower.includes(phrase.toLocaleLowerCase("tr")), `tr ${path} contains "${phrase}"`);
    }
  }
  const all = [...leaves(en), ...leaves(tr)].map(([, text]) => text).join("\n");
  assert.ok(!/8dd4f1aa|discord|stripe|audited|mainnet is live/i.test(all));
});
