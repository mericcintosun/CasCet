import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { readGatewayPrices, type ToolPrice } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS, type Gateway } from "./gateways";
import { BANNED_PHRASES, BANNED_PHRASES_TR } from "./site";
import { CHECK_IDS } from "./status";
import { getDictionary } from "./i18n/dictionaries";
import { tools as en } from "./i18n/en/tools";
import { tools as tr } from "./i18n/tr/tools";
import { checkCommands } from "./tools-page";
import { checkRows, gatewayName, gatewayView, localAmount, networkHeadingText, toolRows, toolsPageView } from "./tools-view";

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
  // Every registry gateway and tool has a plain name and line in both languages.
  for (const dict of [en, tr]) {
    assert.ok(Object.hasOwn(dict.gatewayNames, PUBLIC_TEST_GATEWAY.id));
    for (const tool of PUBLIC_TEST_GATEWAY.tools) {
      assert.ok(Object.hasOwn(dict.toolNames, tool.id), tool.id);
      assert.ok(Object.hasOwn(dict.toolDescriptions, tool.id), tool.id);
    }
    for (const id of CHECK_IDS) assert.ok(dict.setup.checks[id].label, id);
  }
  // The page shows a plain name; the registry keeps the original one for setups and docs.
  assert.equal(gatewayName(PUBLIC_TEST_GATEWAY, en), "CasCet's test tools");
  assert.equal(PUBLIC_TEST_GATEWAY.name, "CasCet public test gateway");
});

test("the Turkish page reads the Turkish strings", () => {
  const t = getDictionary("tr").tools;
  assert.equal(t, tr);
  assert.equal(getDictionary("en").tools, en);
  assert.equal(networkHeadingText("casper:casper-test", t), "Casper test ağı <em>· değeri olmayan test token'ları</em>");
  assert.equal(networkHeadingText("casper:casper", t), "Casper ana ağı · henüz açılmadı");
  assert.equal(gatewayName(PUBLIC_TEST_GATEWAY, t), "CasCet'in test araçları");
  assert.deepEqual(
    checkRows(CHECK_IDS, t).map((r) => r.label),
    ["Araç listesi", "Bağlantı", "Ödeme adımı", "Araç sunucusu", "Ağ ücretleri"],
  );
  assert.equal(gatewayView(PUBLIC_TEST_GATEWAY, null, t, "tr").unread, tr.card.unread);
});

test("the page file renders from the dictionary of its language", () => {
  assert.match(PAGE, /const lang = await readLang\(params\);/);
  assert.match(PAGE, /getDictionary\(lang\)/);
  assert.match(PAGE, /pageMetadata\(\{ lang, path: "\/tools",/);
  assert.match(PAGE, /export const dynamicParams = false;/);
  assert.match(PAGE, /export const revalidate = 120;/);
  // No English or Turkish copy typed into the page or any of its components, folders included.
  const files: [string, string][] = [["page.tsx", PAGE], ...sourceFiles(TOOLS_COMPONENTS)];
  assert.ok(files.length > 8, "the scan reads the section folders");
  for (const [file, source] of files) {
    for (const [, text] of leaves({ en, tr })) {
      if (text.length > 12) assert.ok(!source.includes(text), `${file} types "${text}"`);
    }
  }
});

test("the page keeps the anchors the /status redirect, /connect and the docs link to", () => {
  assert.equal(PUBLIC_TEST_GATEWAY.id, "public-test-gateway");
  const card = readFileSync(new URL("gateway-card/gateway-card.tsx", TOOLS_COMPONENTS), "utf8");
  assert.match(card, /id=\{view\.id\}/);
  assert.equal(gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en").id, "public-test-gateway");
  assert.match(readFileSync(new URL("testnet-section.tsx", TOOLS_COMPONENTS), "utf8"), /id="testnet"/);
  assert.match(readFileSync(new URL("mainnet-section.tsx", TOOLS_COMPONENTS), "utf8"), /id="mainnet"/);
});

test("the section headings name the network; mainnet is not live yet, with no date", () => {
  assert.equal(networkHeadingText("casper:casper-test", en), "Casper test network <em>· test tokens with no value</em>");
  assert.equal(networkHeadingText("casper:casper", en), "Casper mainnet · not live yet");
});

test("each tool shows a plain name, one plain line and its price in dollars (decimal comma in Turkish)", () => {
  assert.ok(LIVE_PRICES);
  const rows = (lang: "en" | "tr") => toolRows(PUBLIC_TEST_GATEWAY, LIVE_PRICES, lang === "en" ? en : tr, lang);
  assert.deepEqual(
    rows("en").map((row) => [row.id, row.name, row.usd, row.stateText]),
    [
      ["get_cspr_market_data", "CSPR market data", "$0.01", null],
      ["get_rwa_price", "Gold and treasury prices", "$0.02", null],
      ["get_defi_yields", "Casper staking yields", "$0.02", null],
    ],
  );
  assert.deepEqual(
    rows("tr").map((row) => row.usd),
    ["$0,01", "$0,02", "$0,02"],
  );
  const [first] = rows("tr");
  assert.deepEqual([first!.nameIsId, first!.descriptionInEnglish, first!.state], [false, false, "priced"]);
  assert.equal(localAmount("10", "tr"), "10");
  // A tool the dictionary does not know shows its id and the registry's English line, marked as such.
  const unknown = { ...PUBLIC_TEST_GATEWAY, tools: [{ ...PUBLIC_TEST_GATEWAY.tools[0]!, id: "new_tool", description: "A new tool" }] };
  const [row] = toolRows(unknown, null, tr, "tr");
  assert.deepEqual([row!.name, row!.nameIsId, row!.description, row!.descriptionInEnglish], ["new_tool", true, "A new tool", true]);
});

test("a price that cannot be shown says so in the page's language", () => {
  const listed: ToolPrice = LIVE_PRICES!.tools[0]!;
  const withPrice = (price: ToolPrice | null) => ({ ...LIVE_PRICES!, tools: price ? [price] : [] });
  for (const [dict, lang] of [[en, "en"], [tr, "tr"]] as const) {
    const first = (prices: Parameters<typeof toolRows>[1]) => toolRows(PUBLIC_TEST_GATEWAY, prices, dict, lang)[0]!;
    assert.deepEqual([first(null).state, first(null).stateText, first(null).usd], ["unread", dict.card.unavailable, null]);
    assert.equal(first(withPrice({ ...listed, listed: false, usd: null, prices: [] })).stateText, dict.card.notOffered);
    assert.equal(first(withPrice({ ...listed, prices: [] })).stateText, dict.card.unavailable);
    // Without a dollar price (or with one that is not a plain decimal) the page shows no token amount in its place.
    assert.equal(first(withPrice({ ...listed, usd: "1e9" })).usd, null);
    assert.deepEqual([first(withPrice({ ...listed, usd: null })).usd, first(withPrice({ ...listed, usd: null })).stateText], [null, dict.card.unavailable]);
  }
});

test("the gateway view holds its name, its tools and its actions, worded for the page", () => {
  const view = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en");
  assert.equal(view.name, "CasCet's test tools");
  assert.equal(view.runBy, "Run by CasCet");
  assert.equal(view.mcpUrl, "https://cascet.mericcintosun.com/mcp");
  assert.deepEqual([view.testnet, view.live, view.presetHref, view.unread], [true, true, "/connect?preset=public-test", null]);
  const mainnet = gatewayView(MAINNET_GATEWAY, null, en, "en");
  assert.deepEqual([mainnet.testnet, mainnet.live, mainnet.presetHref, mainnet.unread], [false, false, null, en.card.unread]);
});

test("the terminal requests are program text, with translated tabs and comments", () => {
  const english = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, en, "en").commands;
  const turkish = gatewayView(PUBLIC_TEST_GATEWAY, LIVE_PRICES, tr, "tr").commands;
  assert.deepEqual(
    turkish.map((c) => [c.id, c.code, c.output]),
    english.map((c) => [c.id, c.code, c.output]),
  );
  assert.deepEqual(
    english.map((c) => [c.tab, c.copyLabel, c.comment]),
    [
      ["List the tools", "the price list command", en.setup.list.comment],
      ["Call without paying", "the unpaid call command", en.setup.unpaid.comment],
    ],
  );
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
  assert.ok(toolsPageView(tr, "tr", () => null).testnet[0]!.rows.every((row) => row.state === "unread"));
});

test("the visible /tools words stay plain: no protocol jargon, environment variables or raw units", () => {
  const visible = [...leaves(en), ...leaves(tr)].filter(([path]) => !path.startsWith("setup.")).map(([, text]) => text);
  for (const text of visible) {
    assert.doesNotMatch(text, /x402|\bMCP\b|facilitator|CEP-18|EIP-712|\b402\b|payTo|settle|CASCET_|raw units|ham birim/i, text);
  }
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
