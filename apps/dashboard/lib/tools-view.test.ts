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
import { LIVE_CHECKS_ANCHOR, checkCommands } from "./tools-page";
import {
  asOfText,
  checkRows,
  checksNotesText,
  checksSummaryText,
  gatewayName,
  gatewayView,
  localAmount,
  networkHeadingText,
  paymentNoteText,
  priceLine,
  toolDescription,
  toolRows,
  toolsPageView,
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
  mcpUrl: "https://gateway.example/mcp",
  discoveryUrl: "https://gateway.example/.well-known/x402.json",
  assets: [{ hash: OFFICIAL_WCSPR["casper:casper"], label: TOKEN_LABELS.wcsprMainnet, symbol: "WCSPR", decimals: 9, issuer: "official" }],
};

const FEE = { facilitator: PUBLIC_TEST_GATEWAY.feePayer.facilitator, upCspr: formatCspr(FEE_PAYER_UP_MOTES), downCspr: formatCspr(FEE_PAYER_DOWN_MOTES) };

/** Every string leaf of an object, with its path. */
function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}

/** Every .ts/.tsx file under a folder, with its path relative to it. */
function sourceFiles(dir: URL, prefix = ""): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry): [string, string][] => {
    if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`);
    return /\.tsx?$/.test(entry.name) ? [[`${prefix}${entry.name}`, readFileSync(new URL(entry.name, dir), "utf8")]] : [];
  });
}

const TOOLS_COMPONENTS = new URL("../components/pages/tools/", import.meta.url);
const PAGE = readFileSync(new URL("../app/[lang]/tools/page.tsx", import.meta.url), "utf8");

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
  assert.equal(networkHeadingText("casper:casper-test", t), "Casper test ağı <em>· değeri olmayan test token'ları</em>");
  assert.equal(networkHeadingText("casper:casper", t), "Casper ana ağı · henüz açılmadı");
  assert.equal(
    paymentNoteText(PUBLIC_TEST_GATEWAY, t),
    "Ödeme: Wrapped CSPR (resmî, test ağı) veya CX402 (CasCet test token'ı). Bunlar değeri olmayan test token'larıdır.",
  );
  assert.equal(gatewayName(PUBLIC_TEST_GATEWAY, t), "CasCet herkese açık test gateway'i");
  assert.equal(toolDescription("get_defi_yields", t), "Casper'daki getiriler: yerel staking ve likit staking (stCSPR)");
  assert.equal(asOfText(null, t, "tr"), tr.card.unread);
  assert.match(asOfText(LIVE_PRICES, t, "tr"), /^Fiyatlar gateway'in kendi listesinden, \d{1,2} \S{3} \d{4}, \d\d:\d\d UTC itibarıyla\.$/);
  assert.deepEqual(checksNotesText(t.checks.notes, 30_000, 60_000), [
    "Kontroller bu siteden en fazla 30 saniyede bir çalışır. Bu sayfa açık kaldığı sürece dakikada bir yeniden sorar.",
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
  assert.match(PAGE, /const lang = await readLang\(params\);/);
  assert.match(PAGE, /getDictionary\(lang\)/);
  assert.match(PAGE, /pageMetadata\(\{ lang, path: "\/tools",/);
  assert.match(PAGE, /export const dynamicParams = false;/);
  assert.match(PAGE, /export const revalidate = 120;/);
  // No English or Turkish copy typed into the page or any of its components, folders included.
  const files: [string, string][] = [["page.tsx", PAGE], ...sourceFiles(TOOLS_COMPONENTS)];
  assert.ok(files.length > 10, "the scan reads the section folders");
  for (const [file, source] of files) {
    for (const [, text] of leaves({ en, tr })) {
      if (text.length > 12) assert.ok(!source.includes(text), `${file} types "${text}"`);
    }
  }
});

test("the page keeps the anchors the /status redirect, the docs and the header link to", () => {
  assert.equal(PUBLIC_TEST_GATEWAY.id, "public-test-gateway");
  const instrument = readFileSync(new URL("gateway-instrument/gateway-instrument.tsx", TOOLS_COMPONENTS), "utf8");
  assert.match(instrument, /id=\{view\.id\}/);
  assert.equal(gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en").id, "public-test-gateway");
  assert.match(readFileSync(new URL("testnet-section.tsx", TOOLS_COMPONENTS), "utf8"), /id="testnet"/);
  assert.match(readFileSync(new URL("mainnet-section.tsx", TOOLS_COMPONENTS), "utf8"), /id="mainnet"/);
  assert.match(PAGE, /<HealthStrip id=\{LIVE_CHECKS_ANCHOR\}/);
  assert.match(PAGE, /checksHref=\{`#\$\{LIVE_CHECKS_ANCHOR\}`\}/);
  assert.equal(LIVE_CHECKS_ANCHOR, "live-checks");
});

test("the section headings name the network; mainnet is not live yet, with no date", () => {
  assert.equal(networkHeadingText("casper:casper-test", en), "Casper testnet <em>· test tokens with no value</em>");
  assert.equal(networkHeadingText("casper:casper", en), "Casper mainnet · not live yet");
});

test("prices read the same in English and use a decimal comma in Turkish", () => {
  assert.ok(LIVE_PRICES);
  const lines = (lang: "en" | "tr") => toolRows(PUBLIC_TEST_GATEWAY, LIVE_PRICES, lang === "en" ? en : tr, lang).map((row) => row.line);
  assert.deepEqual(lines("en"), ["$0.01 · 5.85 WCSPR or 0.5 CX402", "$0.02 · 11.7 WCSPR or 1 CX402", "$0.02 · 11.7 WCSPR or 1 CX402"]);
  assert.deepEqual(lines("tr"), ["$0,01 · 5,85 WCSPR veya 0,5 CX402", "$0,02 · 11,7 WCSPR veya 1 CX402", "$0,02 · 11,7 WCSPR veya 1 CX402"]);
  assert.equal(localAmount("10", "tr"), "10");
});

test("each row carries the numbers its tickers count to and the raw amounts its 402 asks for", () => {
  const [first] = toolRows(PUBLIC_TEST_GATEWAY, LIVE_PRICES, tr, "tr");
  assert.ok(first);
  assert.equal(first.id, "get_cspr_market_data");
  assert.equal(first.request, "POST /tools/get_cspr_market_data");
  assert.equal(first.state, "priced");
  assert.equal(first.stateText, null);
  assert.equal(first.descriptionInEnglish, false);
  assert.deepEqual(first.usd, { text: "$0,01", ticker: { value: 0.01, decimals: 2 } });
  assert.deepEqual(first.prices, [
    { symbol: "WCSPR", amount: "5,85", ticker: { value: 5.85, decimals: 2 }, raw: "5850000000", decimals: 9 },
    { symbol: "CX402", amount: "0,5", ticker: { value: 0.5, decimals: 1 }, raw: "500000000", decimals: 9 },
  ]);
  // A tool the dictionary does not translate shows the registry's English line, marked as English.
  const unknown = { ...PUBLIC_TEST_GATEWAY, tools: [{ ...PUBLIC_TEST_GATEWAY.tools[0]!, id: "new_tool", description: "A new tool" }] };
  const [row] = toolRows(unknown, null, tr, "tr");
  assert.deepEqual([row!.description, row!.descriptionInEnglish, row!.request], ["A new tool", true, "POST /tools/new_tool"]);
});

test("a price that cannot be shown says so in the page's language", () => {
  const listed: ToolPrice = LIVE_PRICES!.tools[0]!;
  const withPrice = (price: ToolPrice | null) => ({ ...LIVE_PRICES!, tools: price ? [price] : [] });
  for (const [dict, lang] of [[en, "en"], [tr, "tr"]] as const) {
    const first = (prices: Parameters<typeof toolRows>[1]) => toolRows(PUBLIC_TEST_GATEWAY, prices, dict, lang)[0]!;
    assert.deepEqual([first(null).state, first(null).line, first(null).usd], ["unread", dict.card.unavailable, null]);
    assert.equal(first(withPrice(null)).line, dict.card.unavailable);
    assert.equal(first(withPrice({ ...listed, listed: false, usd: null, prices: [] })).line, dict.card.notOffered);
    assert.equal(first(withPrice({ ...listed, prices: [] })).line, dict.card.unavailable);
    // Without /pricing the token amounts still show, with no dollar value.
    assert.equal(first(withPrice({ ...listed, usd: null })).line, lang === "en" ? "5.85 WCSPR or 0.5 CX402" : "5,85 WCSPR veya 0,5 CX402");
    // A token amount the page cannot read as a number is not shown; with none left, the tool has no price.
    const unreadable = first(withPrice({ ...listed, prices: listed.prices.map((p) => ({ ...p, amount: "1e9" })) }));
    assert.deepEqual([unreadable.state, unreadable.line, unreadable.usd, unreadable.prices], ["noPrice", dict.card.unavailable, null, [null, null]]);
  }
  assert.equal(priceLine({ stateText: null, usd: null, prices: [null] }, en), en.card.unavailable);
});

test("payment notes name only the official token as Wrapped CSPR and CX402 as the CasCet test token", () => {
  assert.equal(
    paymentNoteText(PUBLIC_TEST_GATEWAY, en),
    "Paid in Wrapped CSPR (official, testnet) or CX402 (CasCet test token): test tokens with no value.",
  );
  assert.equal(paymentNoteText(MAINNET_GATEWAY, en), "Paid in Wrapped CSPR (official).");
  assert.equal(asOfText(LIVE_PRICES, en, "en").startsWith("Prices from the gateway's own list, as of "), true);
});

test("the gateway view holds its identity, facts and actions, worded for the page", () => {
  const view = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en");
  assert.equal(view.name, "CasCet public test gateway");
  assert.equal(view.runBy, "Run by CasCet on Casper testnet");
  assert.equal(view.mcpUrl, "https://cascet.mericcintosun.com/mcp");
  assert.equal(view.payTo, PUBLIC_TEST_GATEWAY.payTo);
  assert.equal(view.payToShort, "005a108d…21a107");
  assert.deepEqual(view.tokens, [
    { symbol: "WCSPR", name: "Wrapped CSPR (official, testnet)", official: true },
    { symbol: "CX402", name: "CX402 (CasCet test token)", official: false },
  ]);
  assert.equal(view.settle, "4–14 s");
  assert.equal(gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, tr, "tr").settle, "4–14 sn");
  assert.deepEqual([view.testnet, view.live, view.presetHref], [true, true, "/connect?preset=public-test"]);
  const mainnet = gatewayView(MAINNET_GATEWAY, null, en, "en");
  assert.deepEqual([mainnet.testnet, mainnet.live, mainnet.presetHref, mainnet.asOf], [false, false, null, en.card.unread]);
});

test("the 'Check it yourself' requests are program text, with translated tabs and comments", () => {
  const english = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en").commands;
  const turkish = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, tr, "tr").commands;
  assert.deepEqual(
    turkish.map((c) => [c.id, c.code, c.output]),
    english.map((c) => [c.id, c.code, c.output]),
  );
  assert.deepEqual(
    english.map((c) => [c.tab, c.copyLabel]),
    [
      ["List the tools", "the price list command"],
      ["See the 402", "the unpaid call command"],
    ],
  );
  assert.equal(english[0]!.comment, '# Prices are in raw units: "amount": "5850000000" is 5.85 WCSPR.');
  assert.equal(turkish[0]!.comment, '# Fiyatlar ham birimle yazılır: "amount": "5850000000", 5,85 WCSPR demektir.');
  assert.equal(english[1]!.comment, en.checkYourself.unpaid.comment);
  // Without prices the comment does not invent an amount.
  assert.equal(gatewayView(PUBLIC_TEST_GATEWAY, null, en, "en").commands[0]!.comment, en.checkYourself.list.commentPlain);
  for (const command of [...english, ...turkish]) assert.ok(command.comment.startsWith("# "));
  assert.equal(english[0]!.code, checkCommands(PUBLIC_TEST_GATEWAY)[0]!.code);
});

test("the page view lists the testnet gateway, the live one and its five checks", () => {
  const view = toolsPageView(en, "en", (id) => (id === PUBLIC_TEST_GATEWAY.id ? LIVE_PRICES : null));
  assert.deepEqual(
    view.testnet.map((g) => g.id),
    ["public-test-gateway"],
  );
  assert.deepEqual(view.mainnet, []);
  assert.equal(view.live?.id, "public-test-gateway");
  assert.deepEqual(
    view.checks.map((c) => c.id),
    [...CHECK_IDS],
  );
  assert.deepEqual(view.checksNotes, checksNotesText(en.checks.notes, 30_000, 60_000));
  assert.equal(view.checksNotes[0], "The checks run from this website at most every 30 seconds. This page asks again every minute while it is open.");
  // Turkish amounts in the fee payer check use the decimal comma.
  const turkish = toolsPageView(tr, "tr", () => null);
  assert.ok(turkish.checks[4]!.meaning.includes(localAmount(FEE.upCspr, "tr")));
  assert.ok(turkish.testnet[0]!.rows.every((row) => row.state === "unread"));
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

test("no /tools string uses a banned phrase, a date for mainnet or a promise of 'soon'", () => {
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
  assert.ok(!/20(2[7-9]|[3-9]\d)|\bsoon\b|\bQ[1-4]\b|yakında|ocak|january/i.test(all), "no date or 'soon' for mainnet");
  for (const file of ["./tools-page.ts", "./tools-view.ts", "./tools-status.ts", "./tools-health.ts", "./tools-amounts.ts"]) {
    assert.ok(!readFileSync(new URL(file, import.meta.url), "utf8").includes("2027"), `${file} names 2027`);
  }
});
