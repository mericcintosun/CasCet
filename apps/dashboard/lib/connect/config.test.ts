import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  allowedPayToOf,
  buildClaudeCodeCommand,
  buildClaudeCodeRemoveCommand,
  buildMcpConfig,
  buildShellCommand,
  CONNECT_NETWORKS,
  connectEnv,
  CONTRACT_SELLER_ERROR,
  fullPathCommand,
  isAbsolutePath,
  jsonKeyPathNote,
  sanitizeServerName,
  sellerRow,
  type ConnectSettings,
} from "./config";
import { tokensToRaw } from "./amounts";
import { CLI_SPEC, DEFAULT_KEY_PATH, shellQuote } from "./cli";
import { presetLimitValues, type LimitValues } from "./start";
import { connectWarnings } from "./warnings";
import { parsePayeeInput } from "../casper/keys";
import { CONNECT_PRESETS, PUBLIC_TEST_GATEWAY, PUBLIC_TEST_PRESET_ID } from "../gateways/registry";
import { BANNED_PHRASES } from "../site/constants";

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

test("an opt-out is dropped once the safety fields are filled in", () => {
  const env = new Map(connectEnv({ ...base, allowAnySeller: true, allowUnlimitedBudget: true }));
  assert.equal(env.has("CASCET_ALLOW_ANY_SELLER"), false);
  assert.equal(env.has("CASCET_ALLOW_UNLIMITED_BUDGET"), false);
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

test("server names are safe mcpServers keys", () => {
  assert.equal(sanitizeServerName("  CasCet Data (prod) "), "cascet-data-prod");
  assert.equal(sanitizeServerName("!!!"), "cascet");
});

// ── /connect rebuild: the reviewed preset, the Claude Code line, the hints and the key command ──

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
const CX402 = PUBLIC_TEST_GATEWAY.assets.find((a) => a.issuer === "cascet-test")!.hash;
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

test("the network names of the registry", () => {
  assert.deepEqual([CONNECT_NETWORKS.testnet.label, CONNECT_NETWORKS.mainnet.label], ["Casper testnet", "Casper mainnet"]);
});

test("the /connect logic modules use no banned phrase and never suggest CasCet's own token", () => {
  // The page port adds the /connect page files, components/connect and the connect dictionaries to this scan.
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const modules = ["config", "cli", "warnings", "amounts", "start", "names", "quote", "tokens"];
  const files = modules.map((name) => join(root, `lib/connect/${name}.ts`));
  for (const file of files) {
    const text = readFileSync(file, "utf8").toLowerCase();
    for (const phrase of BANNED_PHRASES) assert.ok(!text.includes(phrase.toLowerCase()), `${file}: "${phrase}"`);
    // The token hints come from the registry and @cascet/core, never from a hash typed here.
    assert.ok(!text.includes(CX402.slice(0, 8)), `${file}: CasCet's test token is hard-coded`);
  }
});
