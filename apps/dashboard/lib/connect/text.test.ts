import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tokensToRaw } from "./amounts";
import { CLI_VERSION } from "./cli";
import { CONTRACT_SELLER_ERROR, type ConnectSettings } from "./config";
import { gatewayQuote } from "./quote";
import { readConnectStart } from "./start";
import { amountErrorText, coverageText, joinList, localNumber, prefillFieldNames, tokenLabel, usdText, warningText } from "./text";
import { connectWarnings, type ConnectWarningCode } from "./warnings";
import { readGatewayPrices } from "../gateways/prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS } from "../gateways/registry";
import { BANNED } from "../i18n/banned";
import { getDictionary } from "../i18n/dictionaries";
import { connect as en } from "../i18n/en/connect";
import { connect as tr } from "../i18n/tr/connect";
import { limitCoverage, quoteToolsOf } from "./limit-coverage";

const root = fileURLToPath(new URL("../..", import.meta.url));
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const LIVE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, LIVE_PRICES)!;
const TOOLS = quoteToolsOf(LIVE_PRICES)!;
const WCSPR = OFFICIAL_WCSPR["casper:casper-test"];
const tokens = (n: number) => String(BigInt(Math.round(n * 100)) * 10_000_000n);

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
  assert.match(page, /<Preflight t=\{t\.preflight\} copied=\{t\.box\.copied\} facts=\{d\.common\.facts\} \/>/);
  assert.match(page, /<SetupSection t=\{t\}/);
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /export const revalidate = 120;/);
  // No Turkish string is the English one (product names that read the same in every language live in code instead).
  const enLeaves = leaves(en);
  leaves(tr).forEach((text, i) => assert.notEqual(text, enLeaves[i], `tr connect string ${i} is English: ${text}`));
});

test("the page names the four limits as the home page's playground does, and has one disclosure", () => {
  assert.deepEqual(
    [en.limits.sellers.label, en.limits.tokens.label, en.limits.perCall.label, en.limits.perSession.label],
    ["Who it can pay", "Which token", "Most per call", "Most per session"],
  );
  assert.deepEqual(
    [tr.limits.sellers.label, tr.limits.tokens.label, tr.limits.perCall.label, tr.limits.perSession.label],
    ["Kime ödeyebilir", "Hangi token", "Çağrı başına en fazla", "Oturum başına en fazla"],
  );
  assert.equal(en.details.show, "Show setup details");
  assert.equal(tr.details.show, "Kurulum ayrıntılarını göster");
  // The honest basics stay, in plain words: test network today, mainnet not open, nothing real is spent.
  assert.match(en.gateway.listed.about, /no value/);
  assert.match(en.gateway.listed.about, /mainnet is not open yet/);
  assert.match(tr.gateway.listed.about, /ana ağı henüz açılmadı/);
});

test("no technical detail reaches the visible words of /connect", () => {
  // Protocol names, variable names, raw units and dates have no place in the dictionary, in either language.
  const jargon = [/x402/i, /\bMCP\b/, /facilitator/i, /CEP-?18/i, /EIP-?712/i, /\b402\b/, /payTo/, /\bassets?\b/i, /settle/i, /\bgas\b/i, /CASCET_/, /\bmotes?\b/i, /hash/i, /2027|January|Ocak/, /cascet_xyz/, /soon|yakında/i];
  for (const [lang, dict] of [["en", en], ["tr", tr]] as const) {
    for (const text of leaves(dict)) {
      // "CX402" is the test token's own name.
      const plain = text.replaceAll("CX402", "");
      for (const re of jargon) assert.doesNotMatch(plain, re, `${lang}: ${text}`);
    }
  }
});

test("every warning code has plain words in both languages", () => {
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
      for (const text of [enText, trText]) {
        assert.doesNotMatch(text, /\{\w+\}/, `${w.code}: a placeholder is left`);
        // The page's words, never the developer wording of lib/connect/warnings.ts (variable names, flags).
        assert.doesNotMatch(text, /CASCET_|--/, w.code);
      }
    }
  }
  assert.equal(seen.size, 14, [...seen].join(", "));
  const noLimit = connectWarnings({ ...base, maxPerCallRaw: null, maxSessionRaw: null })[0]!;
  assert.equal(warningText(noLimit, tr, ""), tr.warnings.noLimit.replace("{which}", "çağrı başına ve oturum"));
  assert.equal(warningText(noLimit, en, ""), "Set the per-call and session limit, or turn off that check in the setup details.");
});

test("the line under the amounts says how many test tools a call may pay for", () => {
  const coverage = (perCall: number) => coverageText(limitCoverage(QUOTE, TOOLS, [WCSPR], 9, tokens(perCall))!, en);
  assert.deepEqual(coverage(1), { kind: "none", text: en.limits.coverage.none });
  assert.deepEqual(coverage(6), { kind: "some", text: "Your agent can use 1 of the 3 test tools. Pricier calls are blocked." });
  assert.deepEqual(coverage(12), { kind: "all", text: "Your agent can use all 3 test tools at this limit." });
  assert.equal(coverageText(limitCoverage(QUOTE, TOOLS, [WCSPR], 9, tokens(6))!, tr).text, "Ajanın 3 test aracından 1 tanesini kullanabilir. Daha pahalı çağrılar engellenir.");
});

test("an amount of the official token has a dollar value, with a decimal comma in Turkish", () => {
  assert.equal(usdText(QUOTE, [WCSPR], tokens(60), en, "en"), "about $0.10");
  assert.equal(usdText(QUOTE, [WCSPR], tokens(60), tr, "tr"), "yaklaşık $0,10");
  // No rate without a listed gateway, with two tokens, without an amount, or for a token of no value.
  assert.equal(usdText(null, [WCSPR], tokens(60), en, "en"), null);
  assert.equal(usdText(QUOTE, [WCSPR, ASSET], tokens(60), en, "en"), null);
  assert.equal(usdText(QUOTE, [WCSPR], null, en, "en"), null);
  assert.equal(usdText(QUOTE, [PUBLIC_TEST_GATEWAY.assets[1]!.hash], tokens(60), en, "en"), null);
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
    ["web adresi", "satıcılar", "çağrı başına limit"],
  );
  assert.equal(tokenLabel(TOKEN_LABELS.cx402, tr), "CX402 (CasCet test token'ı)");
  assert.equal(tokenLabel(TOKEN_LABELS.cx402, en), "CX402 (CasCet test token)");
  assert.equal(tokenLabel(TOKEN_LABELS.wcsprTestnet, tr), tr.names.wcsprTestnet);
  assert.equal(tokenLabel("Some token", tr), "Some token");
  // The contract-package error is worded for people in both languages, not in the key parser's words.
  assert.notEqual(tr.limits.sellers.contractPackage, CONTRACT_SELLER_ERROR);
  assert.notEqual(en.limits.sellers.contractPackage, CONTRACT_SELLER_ERROR);
});

test("the /connect page, its components and dictionaries stay honest", () => {
  // Every file under components/pages/connect, the setup folder included.
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
  const files = [
    join(root, "app/[lang]/connect/page.tsx"),
    join(root, "lib/connect/text.ts"),
    join(root, "lib/connect/form.ts"),
    join(root, "lib/connect/preview.ts"),
    join(root, "lib/connect/limit-coverage.ts"),
    join(root, "lib/connect/summary.ts"),
    join(root, "lib/i18n/en/connect.ts"),
    join(root, "lib/i18n/tr/connect.ts"),
    ...walk(join(root, "components/pages/connect")),
  ];
  assert.ok(files.some((file) => file.endsWith("setup/amounts-part.tsx")), "the walk reaches the setup files");
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const lower = text.toLocaleLowerCase("tr");
    for (const phrase of [...BANNED.en, ...BANNED.tr]) assert.ok(!lower.includes(phrase.toLocaleLowerCase("tr")), `${file}: "${phrase}"`);
    for (const word of ["cascadecontroller", "discord", "8dd4f1aa", "audited", "denetlendi"]) assert.ok(!lower.includes(word), `${file}: ${word}`);
    // Every command comes from lib/connect/cli.ts (pinned); no file types another CLI version.
    for (const [version] of text.matchAll(/@cascet\/cli@[\w.-]+/g)) assert.equal(version, `@cascet/cli@${CLI_VERSION}`, file);
    // A filled-in value may hold "<" (--accept-tool-changes=<sha256>): markup is parsed before values go in (richFormat).
    assert.ok(!text.includes("rich(format("), `${file}: use richFormat(template, values, renderers)`);
  }
  assert.equal(CLI_VERSION, "0.1.1");
  // The pin note shows the pinned spec in both languages.
  for (const t of [en, tr]) assert.match(t.details.pinNote, /\{version\}/);
});
