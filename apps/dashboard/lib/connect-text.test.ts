import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLI_VERSION,
  connectWarnings,
  CONTRACT_SELLER_ERROR,
  gatewayQuote,
  limitHints,
  perCallHint,
  perCallHintData,
  priceSummary,
  readConnectStart,
  tokensToRaw,
  type ConnectSettings,
  type ConnectWarningCode,
} from "./connect-config";
import {
  amountErrorText,
  joinList,
  limitHintTexts,
  localNumber,
  prefillFieldNames,
  priceSummaryText,
  pricesLine,
  tokenLabel,
  warningText,
} from "./connect-text";
import { readGatewayPrices } from "./gateway-prices";
import { CONNECT_PRESETS, OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, PUBLIC_TEST_PRESET_ID, TOKEN_LABELS } from "./gateways";
import { BANNED } from "./i18n/banned";
import { getDictionary } from "./i18n/dictionaries";
import { connect as en } from "./i18n/en/connect";
import { connect as tr } from "./i18n/tr/connect";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const LIVE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, LIVE_PRICES)!;
const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
const WCSPR = OFFICIAL_WCSPR["casper:casper-test"];

const SELLER = `00${"ab".repeat(32)}`;
const ASSET = "cd".repeat(32);
const base: ConnectSettings = {
  gatewayUrl: "https://gw.example.com/mcp",
  network: "testnet",
  keyPath: "/home/me/keys/agent.pem",
  keyAlgorithm: "ed25519",
  allowedPayTo: [SELLER],
  allowedAssets: [ASSET],
  maxPerCallRaw: "50000000",
  maxSessionRaw: "5000000000",
  allowAnySeller: false,
  allowUnlimitedBudget: false,
  toolPinsPath: null,
  serverName: "cascet",
};

/** Every string of a dictionary slice. */
function leaves(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [];
}

test("the Turkish /connect page reads the Turkish strings, and the English page the English ones", () => {
  assert.equal(getDictionary("tr").connect, tr);
  assert.equal(getDictionary("en").connect, en);
  assert.equal(tr.heading, "Yapay zekâ ajanının harcama limitlerini belirle");
  assert.equal(tr.meta.title, "Ajanının harcama limitlerini belirle");
  assert.equal(en.heading, "Set your agent's spending limits");
  // The page hands the page-language slice to every part: the header, Before you start and the setup.
  const page = readFileSync(join(root, "app/[lang]/connect/page.tsx"), "utf8");
  assert.match(page, /getDictionary\(await readLang\(params\)\)/);
  assert.match(page, /const t = d\.connect;/);
  assert.match(page, /<ConnectHeader t=\{t\} \/>/);
  assert.match(page, /<Preflight t=\{t\.preflight\} copy=\{t\.preview\} facts=\{d\.common\.facts\} \/>/);
  assert.match(page, /<SetupSection t=\{t\}/);
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /export const revalidate = 120;/);
  // No Turkish string is the English one (the five product-name exceptions of the deck live in code instead).
  const enLeaves = leaves(en);
  leaves(tr).forEach((text, i) => assert.notEqual(text, enLeaves[i], `tr connect string ${i} is English: ${text}`));
});

test("every warning code has words in both languages, and the Turkish ones are Turkish", () => {
  const all: ConnectSettings[] = [
    { ...base, allowedPayTo: [], allowedAssets: [], maxPerCallRaw: null, maxSessionRaw: null },
    { ...base, allowedPayTo: [], allowedAssets: [], maxPerCallRaw: null, allowAnySeller: true, allowUnlimitedBudget: true },
    { ...base, maxPerCallRaw: "9000000000", allowedAssets: [ASSET, WCSPR], network: "mainnet", keyPath: "agent.pem", toolPinsPath: "pins.json" },
    { ...base, keyPath: "~/.cascet/agent.pem" },
  ];
  const seen = new Set<ConnectWarningCode>();
  for (const s of all) {
    for (const w of connectWarnings(s, true)) {
      seen.add(w.code);
      const enText = warningText(w, en, "~/.cascet/tool-pins.json");
      const trText = warningText(w, tr, "~/.cascet/tool-pins.json");
      assert.ok(enText && trText && enText !== trText, w.code);
      assert.doesNotMatch(trText, /\{\w+\}/, `${w.code}: a placeholder is left`);
      // The English dictionary says what lib/connect-config.ts says (its tests pin that wording), except that the
      // site calls Cursor and Claude Desktop "MCP apps" (copy deck §3.8), where lib says "MCP host".
      if (w.code !== "jsonKeyPath") assert.equal(enText, w.message.replace("MCP host", "MCP app"), w.code);
    }
  }
  assert.equal(seen.size, 14, [...seen].join(", "));
  const noLimit = connectWarnings({ ...base, maxPerCallRaw: null, maxSessionRaw: null })[0]!;
  assert.equal(warningText(noLimit, tr, ""), tr.warnings.noLimit.replace("{which}", "çağrı başına ve oturum"));
});

test("the limit hints of the public test preset in English match lib, and in Turkish use a decimal comma", () => {
  const args = [QUOTE, PRESET.allowedAssets, PRESET.decimals, PRESET.maxPerCallRaw, PRESET.maxSessionRaw] as const;
  const libHints = limitHints(...args);
  const enHints = limitHintTexts(...args, en, "en");
  // Same facts as lib; the page names the limit to set with its token ("Set 12 WCSPR", copy deck §3.6).
  assert.deepEqual(enHints, { ...libHints, perCall: libHints.perCall!.replace("Set 12,", "Set 12 WCSPR,") });
  const trHints = limitHintTexts(...args, tr, "tr");
  assert.equal(trHints.perCallUsd, "0,0017");
  assert.equal(trHints.sessionUsd, "0,10");
  assert.equal(trHints.rate, "Dolar tutarları satıcının kuruyla hesaplanır: ABD doları başına 585 WCSPR (11 Ara 2026 itibarıyla).");
  assert.equal(
    trHints.perCall,
    "1 WCSPR, bu gateway'deki tüm fiyatların altında; bu yüzden ilk çağrın reddedilir. Limit tam da böyle çalışır. Test token'ın var mı? Limiti 12 WCSPR yap, kurulumunu yeni satırla değiştir ve tekrar sor.",
  );
  assert.equal(limitHintTexts(QUOTE, [ASSET], 9, null, null, tr, "tr").tokens, tr.limits.hints.tokensNone);
  assert.match(limitHintTexts(QUOTE, [WCSPR], 6, null, null, tr, "tr").decimals ?? "", /^Wrapped CSPR \(resmî, test ağı\) için ondalık basamak sayısı 9/);
  // perCallHint keeps its English wording on top of perCallHintData.
  const t = QUOTE.tokens.find((x) => x.asset === WCSPR)!;
  assert.deepEqual(perCallHintData(PRESET.maxPerCallRaw, t, true), { kind: "belowAll", cap: "1 WCSPR", enough: "12", enoughAmount: "12 WCSPR", testnet: true });
  assert.match(perCallHint(PRESET.maxPerCallRaw, t, true)!, /Set 12, replace/);
});

test("the listed gateway's prices line in both languages", () => {
  assert.equal(priceSummaryText(QUOTE, en, "en"), priceSummary(QUOTE));
  assert.equal(priceSummaryText(QUOTE, tr, "tr"), "3 ücretli araç, çağrı başına 5,85–11,7 WCSPR");
  assert.equal(pricesLine(QUOTE, tr, "tr"), "3 ücretli araç, çağrı başına 5,85–11,7 WCSPR (11 Ara 2026 itibarıyla).");
  assert.equal(pricesLine(null, tr, "tr"), tr.gateway.listed.pricesUnread);
  assert.equal(localNumber("0.5 WCSPR", "tr"), "0,5 WCSPR");
  assert.equal(localNumber("0.5 WCSPR", "en"), "0.5 WCSPR");
});

test("amount errors, lists, prefilled fields and token names are in the page language", () => {
  for (const [input, decimals] of [["x", 9], ["0", 9], ["1.0000000001", 9], ["1", 19], ["9".repeat(41), 0]] as const) {
    const r = tokensToRaw(input, decimals);
    assert.equal(r.ok, false);
    const text = amountErrorText(r, tr)!;
    assert.ok(Object.values(tr.limits.amountErrors).some((x) => x.split("{")[0] && text.startsWith(x.split("{")[0]!)), `${input}: ${text}`);
  }
  assert.equal(amountErrorText({ ok: true, raw: "1" }, tr), null);
  assert.equal(joinList(["a", "b", "c"], tr), "a, b ve c");
  assert.equal(joinList(["a"], en), "a");
  const start = readConnectStart(new URLSearchParams({ gateway: "https://x.example/mcp", seller: `${SELLER},${SELLER.replace("ab", "cd")}`, perCall: "1" }));
  assert.deepEqual(
    prefillFieldNames(start.prefill.appliedFields, { sellers: start.prefill.sellers.length, assets: start.prefill.assets.length }, tr),
    ["gateway adresi", "satıcılar", "çağrı başına limit"],
  );
  assert.equal(tokenLabel(TOKEN_LABELS.cx402, tr), "CX402 (CasCet test token'ı)");
  assert.equal(tokenLabel(TOKEN_LABELS.cx402, en), "CX402 (CasCet test token)");
  assert.equal(tokenLabel(TOKEN_LABELS.wcsprTestnet, tr), "Wrapped CSPR (resmî, test ağı)");
  assert.notEqual(tr.limits.sellers.contractPackage, CONTRACT_SELLER_ERROR);
  assert.equal(en.limits.sellers.contractPackage, CONTRACT_SELLER_ERROR);
});

test("the /connect page, its components and dictionaries stay honest", () => {
  // Every file under components/pages/connect, the setup stepper's folders included.
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
  const files = [
    join(root, "app/[lang]/connect/page.tsx"),
    join(root, "lib/connect-text.ts"),
    join(root, "lib/connect-form.ts"),
    join(root, "lib/connect-preview.ts"),
    join(root, "lib/connect-step-summary.ts"),
    join(root, "lib/limit-coverage.ts"),
    join(root, "lib/i18n/en/connect.ts"),
    join(root, "lib/i18n/tr/connect.ts"),
    ...walk(join(root, "components/pages/connect")),
  ];
  assert.ok(files.some((file) => file.endsWith("setup-stepper/steps/limits-step.tsx")), "the walk reaches the step files");
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const lower = text.toLocaleLowerCase("tr");
    for (const phrase of [...BANNED.en, ...BANNED.tr]) assert.ok(!lower.includes(phrase.toLocaleLowerCase("tr")), `${file}: "${phrase}"`);
    for (const word of ["cascadecontroller", "discord", "8dd4f1aa", "audited", "denetlendi"]) assert.ok(!lower.includes(word), `${file}: ${word}`);
    // Every command comes from lib/connect-config.ts (pinned); no file types another CLI version.
    for (const [version] of text.matchAll(/@cascet\/cli@[\w.-]+/g)) assert.equal(version, `@cascet/cli@${CLI_VERSION}`, file);
    // A filled-in value may hold "<" (--accept-tool-changes=<sha256>): markup is parsed before values go in (richFormat).
    assert.ok(!text.includes("rich(format("), `${file}: use richFormat(template, values, renderers)`);
  }
  assert.equal(CLI_VERSION, "0.1.1");
  // The pin note shows the pinned spec in both languages.
  for (const t of [en, tr]) assert.match(t.setup.pinNote, /\{version\}/);
});
