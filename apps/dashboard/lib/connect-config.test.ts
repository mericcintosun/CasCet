import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, existsSync, fstatSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PaymentReceipt } from "@cascet/core";
import { KeyAlgorithm, PrivateKey } from "casper-js-sdk";
import {
  allowedPayToOf,
  approxUsd,
  buildClaudeCodeCommand,
  buildClaudeCodeRemoveCommand,
  buildMcpConfig,
  buildShellCommand,
  CLI_PIN_NOTE,
  CLI_SPEC,
  CLI_VERSION,
  cliCommand,
  CONNECT_NETWORKS,
  connectEnv,
  connectNetworkOf,
  connectWarnings,
  CONTRACT_SELLER_ERROR,
  DEFAULT_KEY_PATH,
  EMPTY_LIMITS,
  fullPathCommand,
  gatewayQuote,
  HONEST_LIMITS,
  isAbsolutePath,
  jsonKeyPathNote,
  KEYGEN_COMMAND,
  KEYGEN_SCRIPT,
  keygenCommand,
  knownToken,
  limitHints,
  listedSellerName,
  perCallHint,
  presetLimitValues,
  PRESET_TAB_LABELS,
  priceSummary,
  rawToTokens,
  readConnectPrefill,
  readConnectStart,
  sanitizeServerName,
  sellerRow,
  SESSION_LINE,
  shellPath,
  shellQuote,
  tokensToRaw,
  type ConnectSettings,
  type LimitValues,
  type QuotedToken,
} from "./connect-config";
import { parsePayeeInput } from "./casper/keys";
import { formatUtcDate } from "./format-date";
import { readGatewayPrices } from "./gateway-prices";
import {
  CONNECT_PRESETS,
  OFFICIAL_WCSPR,
  PUBLIC_TEST_GATEWAY,
  PUBLIC_TEST_PRESET_ID,
  TOKEN_LABELS,
  type ConnectPreset,
} from "./gateways";
import { BANNED_PHRASES } from "./site";
import { spendByAsset } from "./spend";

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
  serverName: "My Gateway!",
};

test("the shell command carries every safety env var and the pinned CLI spec", () => {
  assert.equal(
    buildShellCommand(base),
    [
      "CASCET_KEY_PATH=/home/me/keys/agent.pem \\",
      "CASCET_NETWORK=casper:casper-test \\",
      `CASCET_ALLOWED_PAYTO=${SELLER} \\`,
      `CASCET_ALLOWED_ASSETS=${ASSET} \\`,
      "CASCET_MAX_PER_CALL=50000000 \\",
      "CASCET_MAX_SESSION=5000000000 \\",
      `npx ${CLI_SPEC} connect https://gw.example.com/mcp`,
    ].join("\n"),
  );
  assert.deepEqual(connectWarnings(base), []);
});

test("generated commands pin the hardened CLI release exactly, never latest or 0.1.0 (M13)", () => {
  // npm's latest is 0.1.0, which ignores CASCET_NETWORK, the allowlists and the tool pins.
  assert.notEqual(CLI_VERSION, "latest");
  assert.notEqual(CLI_VERSION, "0.1.0");
  assert.match(CLI_VERSION, /^\d+\.\d+\.\d+$/, "an exact version, not a tag or a range");
  assert.equal(CLI_SPEC, `@cascet/cli@${CLI_VERSION}`);
  assert.equal(buildShellCommand(base).split("\n").at(-1), `npx ${shellQuote(CLI_SPEC)} connect https://gw.example.com/mcp`);
  assert.deepEqual(buildMcpConfig(base).mcpServers["my-gateway"]!.args.slice(0, 2), ["-y", CLI_SPEC]);
  // The spec goes through shell quoting, so a range can never act as a redirect or glob.
  assert.equal(cliCommand("connect x", "@cascet/cli@>0.1.0"), "npx '@cascet/cli@>0.1.0' connect x");
  assert.equal(cliCommand("init x", "@cascet/cli@^0.1.1"), "npx '@cascet/cli@^0.1.1' init x");
  assert.equal(cliCommand("wrap"), `npx ${CLI_SPEC} wrap`);
});

test("the MCP client config is the Claude Desktop / Claude Code mcpServers shape", () => {
  const cfg = buildMcpConfig({ ...base, network: "mainnet", keyAlgorithm: "secp256k1", toolPinsPath: "/home/me/.cascet/pins.json" });
  assert.deepEqual(Object.keys(cfg.mcpServers), ["my-gateway"]);
  const entry = cfg.mcpServers["my-gateway"]!;
  assert.equal(entry.command, "npx");
  assert.deepEqual(entry.args, ["-y", CLI_SPEC, "connect", "https://gw.example.com/mcp"]);
  assert.deepEqual(entry.env, {
    CASCET_KEY_PATH: "/home/me/keys/agent.pem",
    CASCET_KEY_ALGO: "secp256k1",
    CASCET_NETWORK: "casper:casper",
    CASCET_ALLOWED_PAYTO: SELLER,
    CASCET_ALLOWED_ASSETS: ASSET,
    CASCET_MAX_PER_CALL: "50000000",
    CASCET_MAX_SESSION: "5000000000",
    CASCET_TOOL_PINS: "/home/me/.cascet/pins.json",
  });
  // valid JSON round trip
  assert.deepEqual(JSON.parse(JSON.stringify(cfg)), cfg);
});

test("lists are comma-joined", () => {
  const SELLER2 = `account-hash-${"ef".repeat(32)}`;
  const env = new Map(connectEnv({ ...base, allowedPayTo: [SELLER, SELLER2], allowedAssets: [ASSET, "ef".repeat(32)] }));
  assert.equal(env.get("CASCET_ALLOWED_PAYTO"), `${SELLER},${SELLER2}`);
  assert.equal(env.get("CASCET_ALLOWED_ASSETS"), `${ASSET},${"ef".repeat(32)}`);
});

test("contract-package sellers are rejected and never reach CASCET_ALLOWED_PAYTO", () => {
  // cascet connect refuses a contract package in CASCET_ALLOWED_PAYTO, and no facilitator can settle one.
  const pkgHash = "ef".repeat(32);
  for (const input of [`hash-${pkgHash}`, `package-hash-${pkgHash}`, `contract-package-${pkgHash}`, `HASH-${pkgHash.toUpperCase()}`]) {
    const row = sellerRow(input, parsePayeeInput(input));
    assert.equal(row.value, null, input);
    assert.equal(row.error, CONTRACT_SELLER_ERROR, input);
    assert.equal(row.pending, false);
  }
  const rows = [SELLER, `hash-${pkgHash}`].map((input) => sellerRow(input, parsePayeeInput(input)));
  assert.deepEqual(allowedPayToOf(rows), [SELLER]);
  assert.ok(rows.some((r) => r.error), "the page blocks the output while any line has an error");
});

test("seller lines: account hashes as 00…, public keys once converted, the rest are errors", () => {
  const H = "ab".repeat(32);
  assert.deepEqual(sellerRow(`account-hash-${H}`, parsePayeeInput(`account-hash-${H}`)), {
    input: `account-hash-${H}`,
    value: `00${H}`,
    note: "account",
    error: null,
    pending: false,
    retryable: false,
  });
  const key = `01${"cd".repeat(32)}`;
  const parsed = parsePayeeInput(key);
  assert.equal(sellerRow(key, parsed).pending, true, "no conversion yet");
  assert.equal(sellerRow(key, parsed, { pending: true }).pending, true);
  const converted = sellerRow(key, parsed, { hash: H });
  assert.equal(converted.value, `00${H}`);
  assert.equal(converted.note, "converted from public key");
  const invalid = sellerRow(key, parsed, { error: "not a valid Casper public key", retryable: false });
  assert.deepEqual([invalid.value, invalid.error, invalid.retryable], [null, "not a valid Casper public key", false]);
  const offline = sellerRow(key, parsed, { error: "could not load the key converter", retryable: true });
  assert.equal(offline.retryable, true);
  assert.equal(sellerRow(H, parsePayeeInput(H)).value, null, "a bare 64-hex value is ambiguous");
  // Never a raw 01… public key on the allowlist (M01).
  assert.deepEqual(allowedPayToOf([sellerRow(key, parsed)]), []);
  // Duplicates collapse.
  assert.deepEqual(allowedPayToOf([sellerRow(`00${H}`, parsePayeeInput(`00${H}`)), converted]), [`00${H}`]);
});

test("a /connect link prefills fields and lists them, but never switches to mainnet", () => {
  const p = readConnectPrefill(
    new URLSearchParams({
      gateway: " https://gw.example.com/mcp ",
      seller: `${SELLER},${SELLER} 00${"ef".repeat(32)}`,
      asset: ASSET,
      decimals: "9",
      perCall: "0.5",
      network: "mainnet",
    }),
  );
  assert.equal(p.gatewayUrl, "https://gw.example.com/mcp");
  assert.deepEqual(p.sellers, [SELLER, `00${"ef".repeat(32)}`]);
  assert.deepEqual(p.assets, [ASSET]);
  assert.equal(p.decimals, "9");
  assert.equal(p.perCall, "0.5");
  assert.equal(p.session, "");
  // The network is not a prefilled field: the page starts on testnet and only the notice mentions the request.
  assert.equal(p.requestedMainnet, true);
  assert.equal("network" in p, false);
  assert.deepEqual(p.applied, ["gateway URL", "sellers", "token", "token decimals", "per-call cap"]);
  assert.deepEqual(p.appliedFields, ["gatewayUrl", "sellers", "assets", "decimals", "perCall"]);

  assert.deepEqual(readConnectPrefill(null).applied, []);
  assert.deepEqual(readConnectPrefill(new URLSearchParams()).applied, []);
  assert.deepEqual(readConnectPrefill(new URLSearchParams({ network: "mainnet" })).applied, [], "nothing filled in");
  // Out-of-range decimals are ignored, not applied.
  assert.equal(readConnectPrefill(new URLSearchParams({ decimals: "19" })).decimals, null);
  assert.deepEqual(readConnectPrefill(new URLSearchParams({ decimals: "x" })).applied, []);
  assert.deepEqual(readConnectPrefill(new URLSearchParams({ session: "5" })).applied, ["session cap"]);
  assert.deepEqual(readConnectPrefill(new URLSearchParams({ session: "5" })).appliedFields, ["session"]);
});

test("empty safety fields warn and add NO opt-out unless the user explicitly chose it", () => {
  const open = { ...base, allowedPayTo: [], allowedAssets: [], maxPerCallRaw: null, maxSessionRaw: null };
  const env = new Map(connectEnv(open));
  assert.equal(env.has("CASCET_ALLOW_ANY_SELLER"), false);
  assert.equal(env.has("CASCET_ALLOW_UNLIMITED_BUDGET"), false);
  const fields = connectWarnings(open).map((w) => `${w.level}:${w.field}`);
  assert.deepEqual(fields, ["danger:sellers", "danger:assets", "danger:budget"]);
  assert.match(connectWarnings(open)[0]!.message, /refuses to start/);

  const optedOut = { ...open, allowAnySeller: true, allowUnlimitedBudget: true };
  const env2 = new Map(connectEnv(optedOut));
  assert.equal(env2.get("CASCET_ALLOW_ANY_SELLER"), "1");
  assert.equal(env2.get("CASCET_ALLOW_UNLIMITED_BUDGET"), "1");
  assert.match(connectWarnings(optedOut)[0]!.message, /CASCET_ALLOW_ANY_SELLER=1/);
});

test("an opt-out is dropped once the safety fields are filled in", () => {
  const env = new Map(connectEnv({ ...base, allowAnySeller: true, allowUnlimitedBudget: true }));
  assert.equal(env.has("CASCET_ALLOW_ANY_SELLER"), false);
  assert.equal(env.has("CASCET_ALLOW_UNLIMITED_BUDGET"), false);
});

test("other warnings: per-call above session, mainnet, local gateway, relative key and pin paths", () => {
  const w = connectWarnings(
    { ...base, maxPerCallRaw: "10", maxSessionRaw: "5", network: "mainnet", keyPath: "./agent.pem", toolPinsPath: "pins.json" },
    true,
  );
  assert.deepEqual(
    w.map((x) => `${x.level}:${x.field}`),
    ["warning:budget", "warning:network", "info:gateway", "info:key", "info:key"],
  );
  assert.deepEqual(connectWarnings({ ...base, keyPath: "C:\\keys\\agent.pem", toolPinsPath: "/home/me/pins.json" }), []);
  // The CLI expands ~/ in CASCET_TOOL_PINS itself (not in CASCET_KEY_PATH), so only the key path warns, for the JSON only.
  assert.deepEqual(
    connectWarnings({ ...base, keyPath: "~/agent.pem", toolPinsPath: "~/.cascet/pins.json" }).map((x) => [x.level, x.output, x.message]),
    [
      [
        "warning",
        "json",
        'Cursor, Claude Desktop and other MCP hosts do not expand ~, so the JSON needs the full path. Run echo "$HOME/agent.pem" in a terminal and paste what it prints into Key file.',
      ],
    ],
  );
});

test("the JSON config is offered only with a full key path, and the page says how to get one", () => {
  assert.equal(jsonKeyPathNote("/home/me/.cascet/agent.pem"), null);
  assert.equal(jsonKeyPathNote("C:\\keys\\agent.pem"), null);
  assert.equal(
    jsonKeyPathNote(DEFAULT_KEY_PATH),
    'Cursor, Claude Desktop and other MCP hosts do not expand ~, so the JSON needs the full path. Run echo "$HOME/.cascet/agent.pem" in a terminal and paste what it prints into Key file.',
  );
  assert.match(jsonKeyPathNote("./agent.pem")!, /needs the full path to the key file, starting with \/\. Enter it in Key file\.$/);
  assert.match(jsonKeyPathNote("agent.pem")!, /starting with \//);
  assert.equal(fullPathCommand(DEFAULT_KEY_PATH), 'echo "$HOME/.cascet/agent.pem"');
  assert.equal(fullPathCommand("~/my keys/a.pem"), `echo "$HOME"'/my keys/a.pem'`);
  assert.equal(fullPathCommand("./agent.pem"), null);
  assert.equal(fullPathCommand("/abs/agent.pem"), null);
  assert.ok(isAbsolutePath("/abs") && isAbsolutePath("D:/keys") && !isAbsolutePath("~/a") && !isAbsolutePath("a/b"));
});

test(
  "the full-path command prints an absolute path the JSON config accepts",
  { skip: process.platform === "win32" ? "macOS and Linux only (on Windows, WSL)" : false },
  () => {
    const home = mkdtempSync(join(tmpdir(), "cascet-home-"));
    try {
      const printed = execFileSync("/bin/sh", ["-c", fullPathCommand(DEFAULT_KEY_PATH)!], { env: scratchEnv(home), encoding: "utf8" });
      assert.equal(printed, `${join(home, ".cascet", "agent.pem")}\n`);
      assert.equal(jsonKeyPathNote(printed.trim()), null);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  },
);

test("to change a limit, the bridge is removed from Claude Code under its own name first", () => {
  assert.equal(buildClaudeCodeRemoveCommand(base), "claude mcp remove my-gateway");
  assert.equal(buildClaudeCodeRemoveCommand({ serverName: "" }), "claude mcp remove cascet");
  // The same name the add line uses.
  assert.ok(buildClaudeCodeCommand(base).startsWith("claude mcp add my-gateway \\"));
});

test("the session cap is per token: several allowlisted tokens, or any token, multiply what one bridge can pay", () => {
  const OTHER = "ef".repeat(32);
  const two = connectWarnings({ ...base, allowedAssets: [ASSET, OTHER] });
  assert.deepEqual(
    two.map((w) => `${w.level}:${w.field}`),
    ["warning:budget"],
  );
  assert.match(two[0]!.message, /applies to each token on its own/);
  assert.match(two[0]!.message, /as 5000000000 raw units: with 2 tokens allowlisted, one running bridge can pay up to that in every one of them/);
  assert.match(two[0]!.message, /fewer decimals it is more whole tokens/);
  // Any token (explicit opt-out): the cap bounds no total at all.
  const any = connectWarnings({ ...base, allowedAssets: [], allowAnySeller: true });
  assert.ok(any.some((w) => w.field === "budget" && /bounds no total/.test(w.message)));
  // One token, or no session cap: nothing to add.
  assert.deepEqual(connectWarnings(base), []);
  assert.equal(
    connectWarnings({ ...base, allowedAssets: [ASSET, OTHER], maxSessionRaw: null, allowUnlimitedBudget: true }).some((w) => /each token/.test(w.message)),
    false,
  );
});

test("shell quoting keeps injection out of the copied command", () => {
  assert.equal(shellQuote("./agent.pem"), "./agent.pem");
  assert.equal(shellQuote("~/keys/agent.pem"), "~/keys/agent.pem");
  assert.equal(shellQuote("/tmp/my key.pem"), "'/tmp/my key.pem'");
  assert.equal(shellQuote("$(rm -rf ~)"), "'$(rm -rf ~)'");
  assert.equal(shellQuote("it's"), "'it'\\''s'");
  assert.equal(shellQuote("https://gw.example.com/mcp?a=1&b=2"), "'https://gw.example.com/mcp?a=1&b=2'");
  assert.equal(shellQuote(""), "''");
  const cmd = buildShellCommand({ ...base, keyPath: "/tmp/$(whoami).pem" });
  assert.match(cmd, /^CASCET_KEY_PATH='\/tmp\/\$\(whoami\)\.pem' \\$/m);
});

test("token amounts convert exactly to raw units", () => {
  assert.deepEqual(tokensToRaw("0.05", 9), { ok: true, raw: "50000000" });
  assert.deepEqual(tokensToRaw("5", 9), { ok: true, raw: "5000000000" });
  assert.deepEqual(tokensToRaw(" 1.000000001 ", 9), { ok: true, raw: "1000000001" });
  assert.deepEqual(tokensToRaw("3", 0), { ok: true, raw: "3" });
  for (const bad of ["", "0", "0.0", "-1", "1e3", ".5", "1.", "abc", "0x10", "1.0000000001"]) {
    assert.equal(tokensToRaw(bad, 9).ok, false, bad);
  }
  assert.equal(tokensToRaw("1", 19).ok, false);
  assert.equal(tokensToRaw("9".repeat(41), 0).ok, false);
  assert.equal(rawToTokens("50000000", 9), "0.05");
  assert.equal(rawToTokens(5_000_000_000n, 9), "5");
  assert.equal(rawToTokens("7", 0), "7");
});

test("server names are safe mcpServers keys", () => {
  assert.equal(sanitizeServerName("  CasCet Data (prod) "), "cascet-data-prod");
  assert.equal(sanitizeServerName("!!!"), "cascet");
});

test("session spend sums settled receipts per asset for the matching payer", () => {
  const r = (payer: string, asset: string, amountRaw: string, status: "settled" | "failed" = "settled"): PaymentReceipt => ({
    id: Math.random().toString(36),
    createdAt: "2026-10-01T00:00:00Z",
    network: "casper:casper-test",
    server: "s",
    tool: "t",
    payer,
    payTo: SELLER,
    amountRaw,
    asset,
    assetSymbol: "WCSPR",
    status,
  });
  const me = `00${"11".repeat(32)}`;
  const rows = spendByAsset(
    [r(me, `hash-${ASSET}`, "10"), r(me, ASSET.toUpperCase(), "5"), r(me, "ee".repeat(32), "100"), r("other", ASSET, "999"), r(me, ASSET, "7", "failed")],
    (p) => p === me,
  );
  assert.deepEqual(
    rows.map((x) => [x.asset, x.raw, x.calls]),
    [
      ["ee".repeat(32), 100n, 1],
      [ASSET, 15n, 2],
    ],
  );
});

// ── /connect rebuild: the reviewed preset, the Claude Code line, the hints and the key command ──

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
const WCSPR_TESTNET = OFFICIAL_WCSPR["casper:casper-test"];
const CX402 = PUBLIC_TEST_GATEWAY.assets.find((a) => a.issuer === "cascet-test")!.hash;

/** The public test gateway's live documents of 2026-12-11 (lib/fixtures). */
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const LIVE_PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, LIVE_PRICES);
const wcsprQuote = (): QuotedToken => QUOTE!.tokens.find((t) => t.asset === WCSPR_TESTNET)!;
const rawOf = (tokens: string, decimals = 9): string => {
  const r = tokensToRaw(tokens, decimals);
  if (!r.ok) throw new Error(r.error);
  return r.raw;
};

/** What the page builds from a tab's values with the default key file. */
function settingsOf(v: LimitValues): ConnectSettings {
  const list = (text: string) => text.split("\n").filter(Boolean);
  return {
    gatewayUrl: v.gatewayUrl,
    network: v.network,
    keyPath: DEFAULT_KEY_PATH,
    keyAlgorithm: "ed25519",
    allowedPayTo: list(v.sellers),
    allowedAssets: list(v.assets),
    maxPerCallRaw: rawOf(v.perCall, Number(v.decimals)),
    maxSessionRaw: rawOf(v.session, Number(v.decimals)),
    allowAnySeller: false,
    allowUnlimitedBudget: false,
    toolPinsPath: null,
    serverName: "cascet",
  };
}

/** The shells a buyer pastes into, when this machine has them (zsh without its startup files). */
const SHELLS: string[][] =
  process.platform === "win32"
    ? []
    : [["/bin/sh"], ["bash"], ["zsh", "-f"]].filter(([sh, ...flags]) => spawnSync(sh!, [...flags, "-c", "exit 0"]).status === 0);

/** A bare environment for the shell runs: a scratch HOME and PATH, nothing else from this process. */
function scratchEnv(home: string, path = process.env.PATH ?? ""): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", PATH: path, HOME: home };
}

test("?preset=public-test, no query and an unknown preset all open the reviewed preset, without the link warning", () => {
  for (const query of ["preset=public-test", "", "preset=nope", "preset=constructor", "preset=__proto__", "preset=Public-Test", "preset=public-test&network=mainnet"]) {
    const start = readConnectStart(new URLSearchParams(query));
    assert.equal(start.tab, "listed", query);
    assert.equal(start.preset, PRESET, query);
    assert.deepEqual(start.prefill.applied, [], `${query}: nothing for "Prefilled from the link you opened"`);
    assert.deepEqual(
      start.listed,
      {
        gatewayUrl: PUBLIC_TEST_GATEWAY.mcpUrl,
        network: "testnet",
        sellers: PUBLIC_TEST_GATEWAY.payTo,
        assets: WCSPR_TESTNET,
        decimals: "9",
        perCall: "1",
        session: "60",
      },
      query,
    );
    assert.deepEqual(start.other, EMPTY_LIMITS, query);
  }
  assert.deepEqual(readConnectStart(null).listed, presetLimitValues(PRESET));
  assert.equal(PRESET_TAB_LABELS[PUBLIC_TEST_PRESET_ID], "Public test gateway");
});

test("every other parameter stays untrusted: it fills the Another gateway tab, which opens under the warning", () => {
  const evil = `00${"ef".repeat(32)}`;
  const start = readConnectStart(
    new URLSearchParams({ preset: "public-test", gateway: "https://evil.example/mcp", seller: evil, perCall: "500", network: "mainnet" }),
  );
  assert.equal(start.tab, "other");
  assert.deepEqual(start.prefill.applied, ["gateway URL", "seller", "per-call cap"]);
  assert.equal(start.prefill.requestedMainnet, true);
  assert.deepEqual(start.other, { ...EMPTY_LIMITS, gatewayUrl: "https://evil.example/mcp", sellers: evil, perCall: "500" });
  assert.equal(start.other.network, "testnet", "a link never selects mainnet");
  assert.deepEqual(start.listed, presetLimitValues(PRESET), "the reviewed tab keeps the preset");
  assert.equal(readConnectStart(new URLSearchParams({ seller: evil })).tab, "other");
});

test("a preset never selects mainnet", () => {
  const mainnetPreset: ConnectPreset = { ...PRESET, network: "casper:casper" };
  assert.equal(presetLimitValues(mainnetPreset), null);
  for (const p of Object.values(CONNECT_PRESETS)) assert.equal(presetLimitValues(p)?.network, "testnet", p.id);
  assert.equal(connectNetworkOf("casper:casper-test"), "testnet");
  assert.equal(connectNetworkOf("casper:casper"), "mainnet");
  assert.equal(connectNetworkOf("casper:casper-test "), null);
});

test("the preset's Claude Code line is the README's: four limits, the key under $HOME, the pinned CLI", () => {
  const s = settingsOf(presetLimitValues(PRESET)!);
  assert.equal(
    buildClaudeCodeCommand(s),
    [
      "claude mcp add cascet \\",
      '  -e CASCET_KEY_PATH="$HOME/.cascet/agent.pem" \\',
      "  -e CASCET_NETWORK=casper:casper-test \\",
      "  -e CASCET_ALLOWED_PAYTO=005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107 \\",
      "  -e CASCET_ALLOWED_ASSETS=3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e \\",
      "  -e CASCET_MAX_PER_CALL=1000000000 \\",
      "  -e CASCET_MAX_SESSION=60000000000 \\",
      "  -- npx -y @cascet/cli@0.1.1 connect https://cascet.mericcintosun.com/mcp",
    ].join("\n"),
  );
  assert.equal(buildShellCommand(s).split("\n")[0], 'CASCET_KEY_PATH="$HOME/.cascet/agent.pem" \\');
  // Only the JSON would keep the ~, so its warning is the only one, and it is marked for the JSON tab,
  // which shows it instead of the JSON (jsonKeyPathNote).
  assert.deepEqual(
    connectWarnings(s).map((w) => `${w.level}:${w.field}:${w.output ?? "every output"}`),
    ["warning:key:json"],
  );
  assert.equal(connectWarnings(s)[0]!.message, jsonKeyPathNote(s.keyPath));
  assert.equal(buildMcpConfig(s).mcpServers.cascet!.env.CASCET_KEY_PATH, DEFAULT_KEY_PATH);
  assert.equal(connectWarnings({ ...s, keyPath: "./agent.pem" })[0]!.output, undefined, "a relative path affects every output");
  assert.deepEqual(connectWarnings({ ...s, keyPath: "/home/me/.cascet/agent.pem" }), []);
});

test("a ~/ key path becomes $HOME in the commands, quoted so that nothing else expands", () => {
  assert.equal(shellPath("~/.cascet/agent.pem"), '"$HOME/.cascet/agent.pem"');
  assert.equal(shellPath("~/my keys/agent.pem"), `"$HOME"'/my keys/agent.pem'`);
  assert.equal(shellPath("~/$(id).pem"), `"$HOME"'/$(id).pem'`);
  assert.equal(shellPath("~/it's.pem"), `"$HOME"'/it'\\''s.pem'`);
  assert.equal(shellPath("/abs/agent.pem"), "/abs/agent.pem");
  assert.equal(shellPath("~user/agent.pem"), "'~user/agent.pem'");
  assert.equal(shellPath("$HOME/agent.pem"), "'$HOME/agent.pem'", "a typed $ stays literal");
});

test("hostile values reach Claude Code as plain text: the shell runs nothing and splits nothing", () => {
  assert.ok(SHELLS.length > 0 || process.platform === "win32", "a POSIX shell to test with");
  const dir = mkdtempSync(join(tmpdir(), "cascet-quote-"));
  try {
    const marker = join(dir, "pwned");
    const s: ConnectSettings = {
      ...base,
      keyPath: `~/keys/$(touch ${marker})/it's "x" \`touch ${marker}\` *.pem`,
      toolPinsPath: `/tmp/pins $(touch ${marker});rm -rf ~ .json`,
      serverName: `My Agent; touch ${marker}`,
      gatewayUrl: `https://gw.example.com/mcp?a=$(touch ${marker})&b='c'#x`,
    };
    for (const [sh, ...flags] of SHELLS) {
      const out = execFileSync(sh!, [...flags, "-c", `printf '%s\\0' ${buildClaudeCodeCommand(s)}`], {
        cwd: dir,
        env: scratchEnv(dir),
        encoding: "utf8",
      });
      assert.deepEqual(
        out.split("\0").slice(0, -1),
        [
          "claude",
          "mcp",
          "add",
          sanitizeServerName(s.serverName),
          "-e",
          `CASCET_KEY_PATH=${dir}/keys/$(touch ${marker})/it's "x" \`touch ${marker}\` *.pem`,
          "-e",
          "CASCET_NETWORK=casper:casper-test",
          "-e",
          `CASCET_ALLOWED_PAYTO=${SELLER}`,
          "-e",
          `CASCET_ALLOWED_ASSETS=${ASSET}`,
          "-e",
          "CASCET_MAX_PER_CALL=50000000",
          "-e",
          "CASCET_MAX_SESSION=5000000000",
          "-e",
          `CASCET_TOOL_PINS=/tmp/pins $(touch ${marker});rm -rf ~ .json`,
          "--",
          "npx",
          "-y",
          CLI_SPEC,
          "connect",
          s.gatewayUrl,
        ],
        sh,
      );
      assert.equal(existsSync(marker), false, `${sh} ran nothing`);
    }
    assert.match(sanitizeServerName(s.serverName), /^[a-z0-9][a-z0-9_-]*$/, "the name can never read as an option");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the shell command hands the same values to the CLI, quoted the same way", () => {
  const dir = mkdtempSync(join(tmpdir(), "cascet-shell-"));
  try {
    const marker = join(dir, "pwned");
    const probe = join(dir, "probe.cjs");
    writeFileSync(
      probe,
      "process.stdout.write(JSON.stringify({env:Object.fromEntries(Object.entries(process.env).filter(([k])=>k.startsWith('CASCET_'))),argv:process.argv.slice(2)}))",
    );
    const s: ConnectSettings = { ...base, keyPath: `~/my keys/$(touch ${marker}).pem`, gatewayUrl: `https://gw.example.com/mcp?a=1&b=$(touch ${marker})` };
    const command = buildShellCommand(s).replace(`npx ${shellQuote(CLI_SPEC)} `, `${shellQuote(process.execPath)} ${shellQuote(probe)} `);
    assert.notEqual(command, buildShellCommand(s), "the probe replaced the CLI");
    for (const [sh, ...flags] of SHELLS) {
      const out = execFileSync(sh!, [...flags, "-c", command], { cwd: dir, env: scratchEnv(dir), encoding: "utf8" });
      assert.deepEqual(
        JSON.parse(out),
        {
          env: {
            CASCET_KEY_PATH: `${dir}/my keys/$(touch ${marker}).pem`,
            CASCET_NETWORK: "casper:casper-test",
            CASCET_ALLOWED_PAYTO: SELLER,
            CASCET_ALLOWED_ASSETS: ASSET,
            CASCET_MAX_PER_CALL: "50000000",
            CASCET_MAX_SESSION: "5000000000",
          },
          argv: ["connect", s.gatewayUrl],
        },
        sh,
      );
      assert.equal(existsSync(marker), false, `${sh} ran nothing`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the live prices condense to one dated rate per token", () => {
  assert.ok(QUOTE);
  assert.equal(QUOTE.gatewayId, PUBLIC_TEST_GATEWAY.id);
  assert.equal(QUOTE.mcpUrl, PUBLIC_TEST_GATEWAY.mcpUrl);
  assert.equal(QUOTE.network, "casper:casper-test");
  assert.equal(formatUtcDate(QUOTE.asOf), "11 Dec 2026");
  assert.deepEqual(QUOTE.tokens, [
    { asset: WCSPR_TESTNET, symbol: "WCSPR", decimals: 9, perUsd: "585", pricesRaw: ["5850000000", "11700000000", "11700000000"] },
    { asset: CX402, symbol: "CX402", decimals: 9, perUsd: "50", pricesRaw: ["500000000", "1000000000", "1000000000"] },
  ]);
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, null), null, "unreadable prices: no ≈ $ and no hint");
  const unlisted = { ...LIVE_PRICES, tools: LIVE_PRICES.tools.map((t) => ({ ...t, listed: false, prices: [] })) };
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, unlisted), null);
  assert.equal(gatewayQuote({ ...PUBLIC_TEST_GATEWAY, id: "another" }, LIVE_PRICES), null, "prices of another gateway");
  // A tool with no price in a token: that token gets no rate and no hint.
  const partial = {
    ...LIVE_PRICES,
    tools: LIVE_PRICES.tools.map((t, i) => (i === 0 ? { ...t, prices: t.prices.filter((p) => p.asset !== CX402) } : t)),
  };
  const cx = gatewayQuote(PUBLIC_TEST_GATEWAY, partial)!.tokens.find((t) => t.asset === CX402)!;
  assert.deepEqual([cx.perUsd, cx.pricesRaw], [null, []]);
  // Tools that imply different rates: no single rate to show.
  const mixed = {
    ...LIVE_PRICES,
    tools: LIVE_PRICES.tools.map((t, i) => (i === 0 ? { ...t, prices: t.prices.map((p) => ({ ...p, perUsd: "600" })) } : t)),
  };
  assert.equal(gatewayQuote(PUBLIC_TEST_GATEWAY, mixed)!.tokens[0]!.perUsd, null);
  assert.equal(formatUtcDate("not a date"), null);
  assert.equal(formatUtcDate("2027-01-05T23:59:59Z"), "5 Jan 2027");
});

test("≈ $ at the gateway's rate: two significant digits under a dollar, cents from a dollar up", () => {
  const usd = (tokens: string) => approxUsd(rawOf(tokens), 9, "585");
  assert.equal(usd("1"), "0.0017");
  assert.equal(usd("12"), "0.021");
  assert.equal(usd("60"), "0.10");
  assert.equal(usd("5.85"), "0.010");
  assert.equal(usd("1000"), "1.71");
  assert.equal(approxUsd(rawOf("5"), 9, "50"), "0.10");
  assert.equal(approxUsd("1", 0, "0.5"), "2.00");
  for (const [raw, decimals, rate] of [
    ["", 9, "585"],
    ["x", 9, "585"],
    ["1", 9, "0"],
    ["1", 9, "-1"],
    ["1", 9, "1e3"],
    ["1", 19, "585"],
  ] as const) {
    assert.equal(approxUsd(raw, decimals, rate), null, `${raw} ${decimals} ${rate}`);
  }
  assert.equal(approxUsd("1", 18, "585"), null, "rounds to nothing");
  assert.equal(approxUsd("1", 18, "0.2"), "0.000000000000000005", "one digit at the finest step, never a crash");
  assert.equal(approxUsd("1", 9, "585"), "0.0000000000017", "one raw unit");
});

test("the per-call hint: below every price the first call is refused, and it names the limit that covers them all", () => {
  const t = wcsprQuote();
  // The preset's 1 WCSPR against the live 5.85, 11.7 and 11.7: exactly the design's line.
  for (const price of t.pricesRaw) assert.ok(BigInt(price) > BigInt(PRESET.maxPerCallRaw));
  assert.equal(
    perCallHint(PRESET.maxPerCallRaw, t, true),
    "1 WCSPR is below every price on this gateway, so your first call is refused. That is the limit working. Got test tokens? Set 12, replace your setup with the new line, and ask again.",
  );
  assert.equal(perCallHint(rawOf("12"), t, true), "Every tool on this gateway costs 11.7 WCSPR or less, so this limit lets each call through.");
  assert.equal(
    perCallHint(rawOf("11.7"), t, true),
    "Every tool on this gateway costs 11.7 WCSPR or less, so this limit lets each call through.",
    "a price equal to the limit is paid (policy.ts refuses only amount > limit)",
  );
  assert.equal(perCallHint(rawOf("6"), t, true), "2 of the 3 tools on this gateway cost more than 6 WCSPR, so calls to them are refused.");
  assert.equal(
    perCallHint(rawOf("6"), { ...t, pricesRaw: ["5850000000", "11700000000"] }, true),
    "1 of the 2 tools on this gateway costs more than 6 WCSPR, so calls to it are refused.",
  );
  assert.equal(
    perCallHint(rawOf("0.5"), t, false),
    "0.5 WCSPR is below every price on this gateway, so your first call is refused. That is the limit working. Set 12, replace your setup with the new line, and ask again.",
  );
  assert.equal(perCallHint(rawOf("1"), { ...t, pricesRaw: [] }, true), null, "no prices, no claim");
  assert.equal(perCallHint("1.5", t, true), null);
});

test("the limit hints of the test preset: ≈ $ at the seller's dated rate, and the refused first call", () => {
  assert.deepEqual(limitHints(QUOTE, PRESET.allowedAssets, PRESET.decimals, PRESET.maxPerCallRaw, PRESET.maxSessionRaw), {
    perCallUsd: "0.0017",
    sessionUsd: "0.10",
    rate: "Dollar amounts use the seller's rate of 585 WCSPR per US dollar, read 11 Dec 2026.",
    perCall:
      "1 WCSPR is below every price on this gateway, so your first call is refused. That is the limit working. Got test tokens? Set 12, replace your setup with the new line, and ask again.",
    decimals: null,
    tokens: null,
  });
  const twelve = limitHints(QUOTE, PRESET.allowedAssets, 9, rawOf("12"), null);
  assert.equal(twelve.perCallUsd, "0.021");
  assert.equal(twelve.sessionUsd, null, "no session limit, no ≈ $");
  assert.match(twelve.perCall!, /^Every tool on this gateway costs 11\.7 WCSPR or less/);
});

test("the limit hints stay quiet when one line would mislead", () => {
  const none = { perCallUsd: null, sessionUsd: null, rate: null, perCall: null, decimals: null, tokens: null };
  const cap = PRESET.maxPerCallRaw;
  assert.deepEqual(limitHints(null, PRESET.allowedAssets, 9, cap, cap), none, "prices not read");
  assert.deepEqual(limitHints(QUOTE, [], 9, cap, cap), none, "no token allowed yet");
  assert.deepEqual(limitHints(QUOTE, [WCSPR_TESTNET, CX402], 9, cap, cap), none, "two tokens: the setup warns instead");
  assert.deepEqual(
    limitHints(QUOTE, [OFFICIAL_WCSPR["casper:casper"]], 9, cap, cap),
    { ...none, tokens: "This gateway accepts none of these tokens, so every paid call is refused." },
  );
  assert.deepEqual(limitHints(QUOTE, [WCSPR_TESTNET], 6, cap, cap), {
    ...none,
    decimals: "Wrapped CSPR (official, testnet) has 9 decimals, but the limits are converted with 6. Set Token decimals under Advanced to 9.",
  });
  // CasCet's test token: the refusal hint, but no dollar amount for a token with no value.
  const cx = limitHints(QUOTE, [CX402], 9, rawOf("0.25"), rawOf("5"));
  assert.equal(cx.perCallUsd, null);
  assert.equal(cx.sessionUsd, null);
  assert.equal(cx.rate, null);
  assert.equal(
    cx.perCall,
    "0.25 CX402 is below every price on this gateway, so your first call is refused. That is the limit working. Got test tokens? Set 1, replace your setup with the new line, and ask again.",
  );
  // A quote without dollar prices (/pricing could not be read): no ≈ $, the refusal hint still holds.
  const noUsd = { ...QUOTE!, tokens: QUOTE!.tokens.map((t) => ({ ...t, perUsd: null })) };
  const h = limitHints(noUsd, PRESET.allowedAssets, 9, cap, cap);
  assert.equal(h.rate, null);
  assert.equal(h.perCallUsd, null);
  assert.match(h.perCall!, /^1 WCSPR is below every price/);
  assert.equal(limitHints({ ...QUOTE!, asOf: "garbage" }, PRESET.allowedAssets, 9, cap, cap).rate, "Dollar amounts use the seller's rate of 585 WCSPR per US dollar.");
});

test("the price summary names the preferred token's range, or nothing without full prices", () => {
  assert.equal(priceSummary(QUOTE!), "3 paid tools, 5.85 to 11.7 WCSPR a call");
  const one = { ...QUOTE!, tokens: [{ ...wcsprQuote(), pricesRaw: ["5850000000"] }] };
  assert.equal(priceSummary(one), "1 paid tool, 5.85 WCSPR a call");
  assert.equal(priceSummary({ ...QUOTE!, tokens: QUOTE!.tokens.map((t) => ({ ...t, pricesRaw: [] })) }), null);
});

test("tokens and sellers are named from the registry: official Wrapped CSPR, CX402 as CasCet's test token", () => {
  assert.deepEqual(knownToken(WCSPR_TESTNET), {
    hash: WCSPR_TESTNET,
    label: TOKEN_LABELS.wcsprTestnet,
    symbol: "WCSPR",
    network: "casper:casper-test",
    issuer: "official",
  });
  assert.deepEqual(knownToken(`hash-${OFFICIAL_WCSPR["casper:casper"].toUpperCase()}`), {
    hash: OFFICIAL_WCSPR["casper:casper"],
    label: TOKEN_LABELS.wcsprMainnet,
    symbol: "WCSPR",
    network: "casper:casper",
    issuer: "official",
  });
  assert.deepEqual(knownToken(CX402), {
    hash: CX402,
    label: "CX402 (CasCet test token)",
    symbol: "CX402",
    network: "casper:casper-test",
    issuer: "cascet-test",
  });
  assert.equal(knownToken(ASSET), null);
  assert.equal(listedSellerName(PUBLIC_TEST_GATEWAY.payTo), "CasCet public test gateway");
  assert.equal(listedSellerName(PUBLIC_TEST_GATEWAY.payTo.toUpperCase()), "CasCet public test gateway");
  assert.equal(listedSellerName(SELLER), null);
});

test("the fixed copy: the pin note, the three honest limits, the session line and the network names", () => {
  assert.equal(CLI_PIN_NOTE, "0.1.0 is deprecated on npm and ignores these limits; every command pins 0.1.1.");
  assert.deepEqual(
    [...HONEST_LIMITS],
    [
      "The bridge on your machine enforces the limits, not a contract.",
      "The session total starts again when the bridge restarts.",
      "The hard ceiling is the balance of the key, so fund it with only what you are willing to spend.",
    ],
  );
  assert.equal(SESSION_LINE, "A session lasts while the bridge runs; restarting it starts a new total.");
  assert.deepEqual([CONNECT_NETWORKS.testnet.label, CONNECT_NETWORKS.mainnet.label], ["Casper testnet", "Casper mainnet"]);
});

test("the key command is the README's, and a shell hands its script to node unchanged", () => {
  assert.equal(
    KEYGEN_COMMAND,
    `mkdir -p -m 700 ~/.cascet && node -e "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))" ~/.cascet/agent.pem`,
  );
  assert.doesNotMatch(KEYGEN_SCRIPT, /["$`\\!]/);
  assert.equal(DEFAULT_KEY_PATH, "~/.cascet/agent.pem");
  // The same command for another key file in ~/.cascet (the seller's fee payer on /sell); only plain names.
  assert.equal(keygenCommand("fee-payer.pem"), KEYGEN_COMMAND.replace(/agent\.pem$/, "fee-payer.pem"));
  for (const bad of ["../agent.pem", "a b.pem", "agent", "$(x).pem", "key.pem;rm"]) {
    assert.throws(() => keygenCommand(bad), /not a plain \.pem file name/, bad);
  }
});

test(
  "the key command writes a 0600 ed25519 key once, prints its public key, and the bridge's SDK reads it",
  { skip: process.platform === "win32" ? "macOS and Linux only (on Windows, WSL)" : false },
  () => {
    const home = mkdtempSync(join(tmpdir(), "cascet-keygen-"));
    try {
      const env = scratchEnv(home, [dirname(process.execPath), process.env.PATH ?? ""].join(delimiter));
      const run = () => execFileSync("/bin/sh", ["-c", KEYGEN_COMMAND], { cwd: home, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      const printed = run();
      assert.match(printed, /^public key: 01[0-9a-f]{64}\n$/);
      const pem = join(home, ".cascet", "agent.pem");
      assert.equal(statSync(join(home, ".cascet")).mode & 0o777, 0o700);
      // Mode and contents come from one open file, so both describe the same file.
      const readKey = () => {
        const fd = openSync(pem, "r");
        try {
          return { mode: fstatSync(fd).mode & 0o777, text: readFileSync(fd, "utf8") };
        } finally {
          closeSync(fd);
        }
      };
      const first = readKey();
      assert.equal(first.mode, 0o600, "readable only by you");
      const written = first.text;
      // assert.ok, not match/equal: a failure must never print the (throwaway) private key.
      assert.ok(/^-----BEGIN PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+-----END PRIVATE KEY-----\n$/.test(written), "a PKCS#8 PEM file");
      assert.throws(run, /EEXIST/, "a second run refuses to overwrite the key");
      assert.ok(readKey().text === written, "and leaves it as it was");
      // The bridge loads the key with casper-js-sdk (packages/client/src/casper-scheme.ts): same algorithm, same public key.
      const key = PrivateKey.fromPem(written, KeyAlgorithm.ED25519);
      assert.equal(`public key: ${key.publicKey.toHex()}\n`, printed);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  },
);

test("the /connect sources use no banned phrase and never suggest CasCet's own token", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = [
    join(root, "app/connect/page.tsx"),
    join(root, "lib/connect-config.ts"),
    join(root, "lib/connect-tokens.ts"),
    ...readdirSync(join(root, "components/connect")).map((f) => join(root, "components/connect", f)),
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8").toLowerCase();
    for (const phrase of BANNED_PHRASES) assert.ok(!text.includes(phrase.toLowerCase()), `${file}: "${phrase}"`);
    // The token hints come from the registry and @cascet/core, never from a hash typed here.
    assert.ok(!text.includes(CX402.slice(0, 8)), `${file}: CasCet's test token is hard-coded`);
  }
});
