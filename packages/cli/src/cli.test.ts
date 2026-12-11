import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
/** tsx's loader by URL, so the CLI also starts from a working directory outside the repo. */
const TSX = import.meta.resolve("tsx");
const PACKAGE_VERSION = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

/** Env that passes every connect check before the tool pins (CASCET_KEY_PATH only has to exist). */
const CONNECT_ENV = {
  CASCET_KEY_PATH: CLI,
  CASCET_ALLOWED_PAYTO: "00" + "a1".repeat(32),
  CASCET_ALLOWED_ASSETS: "hash-" + "d4".repeat(32),
  CASCET_MAX_PER_CALL: "1000",
  CASCET_MAX_SESSION: "5000",
};

/** Run the CLI entry point in a child process (through tsx) with a controlled environment. */
function run(args: string[], env: Record<string, string> = {}, cwd?: string) {
  const result = spawnSync(process.execPath, ["--import", TSX, CLI, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    timeout: 60_000,
    ...(cwd ? { cwd } : {}),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Run `body` in a new temporary directory, removed afterwards. */
function inTempDir(body: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "cascet-cli-test-"));
  try {
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The config `cascet init` wrote in `dir`. */
function writtenConfig(dir: string): Record<string, any> {
  return JSON.parse(readFileSync(join(dir, "cascet.config.json"), "utf8")) as Record<string, any>;
}

describe("cascet CLI", () => {
  it("--help and --version exit 0 (L18)", () => {
    const help = run(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /cascet account-hash <public-key>/);
    assert.match(help.stdout, /cascet init \[name\] \[--network mainnet\|testnet\]/);
    assert.match(help.stdout, /--allow-any-seller/);
    assert.match(help.stdout, /CASCET_PREFER_STYLES/);
    const version = run(["--version"]);
    assert.equal(version.status, 0);
    assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+/);
  });

  it("init --network mainnet writes the mainnet template and pins this CLI's version in the next steps", () => {
    inTempDir(dir => {
      const result = run(["init", "--network", "mainnet", "demo"], {}, dir);
      assert.equal(result.status, 0, result.stderr);
      const cfg = writtenConfig(dir);
      assert.equal(cfg.name, "demo");
      assert.equal(cfg.network, "casper:casper");
      assert.equal(cfg.asset.packageHash, "hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6");
      assert.equal(cfg.facilitator.apiKey, "${CSPR_CLOUD_TOKEN}");
      assert.equal("tokensPerUsd" in cfg.asset, false);
      assert.match(PACKAGE_VERSION, /^\d+\.\d+\.\d+/);
      assert.ok(result.stdout.includes(`npx -y @cascet/cli@${PACKAGE_VERSION} wrap`), result.stdout);
      assert.doesNotMatch(result.stdout, /pnpm|checkout/);
    });
  });

  it("init without --network still writes the testnet template, with CasCet's token labelled CX402", () => {
    inTempDir(dir => {
      const result = run(["init", "--network=testnet"], {}, dir);
      assert.equal(result.status, 0, result.stderr);
      const plain = writtenConfig(dir);
      rmSync(join(dir, "cascet.config.json"));
      assert.equal(run(["init"], {}, dir).status, 0);
      assert.deepEqual(writtenConfig(dir), plain);
      assert.equal(plain.network, "casper:casper-test");
      assert.equal(plain.name, "my-paid-mcp");
      assert.equal(plain.asset.symbol, "CX402");
    });
  });

  it("init refuses an unknown --network and writes nothing", () => {
    inTempDir(dir => {
      const result = run(["init", "--network=devnet"], {}, dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /--network must be "mainnet" or "testnet"; got "devnet"/);
      assert.equal(existsSync(join(dir, "cascet.config.json")), false);
    });
  });

  it("account-hash prints only the 00-prefixed payTo on stdout", () => {
    const result = run(["account-hash", "01" + "11".repeat(32)]);
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), "0033b261261c76ab5a249ae145461cadc722dc67ed59cf0e9c538b6c2b366ec463");
  });

  it("account-hash rejects garbage without a stack trace", () => {
    const result = run(["account-hash", "not-a-key"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /expected a Casper public key/);
    assert.doesNotMatch(result.stderr, /\bat .*\(.*:\d+:\d+\)/);
  });

  it("connect refuses to start without allowlists and budgets", () => {
    const result = run(["connect", "http://localhost:4402/mcp"], { CASCET_KEY_PATH: CLI });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /CASCET_ALLOWED_PAYTO and CASCET_ALLOWED_ASSETS are required/);
  });

  it("connect fails before starting when the tool pin file is unreadable", () => {
    const dir = mkdtempSync(join(tmpdir(), "cascet-cli-test-"));
    try {
      const pins = join(dir, "pins.json");
      writeFileSync(pins, "{ broken");
      const result = run(["connect", "http://localhost:4402/mcp"], { ...CONNECT_ENV, CASCET_TOOL_PINS: pins });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /CASCET_TOOL_PINS: the tool pin file .* is not valid JSON/);
      assert.doesNotMatch(result.stderr, /bridge up/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it(
    "connect fails before starting when new tool pins could not be saved",
    { skip: process.platform === "win32" || process.getuid?.() === 0 },
    () => {
      const dir = mkdtempSync(join(tmpdir(), "cascet-cli-test-"));
      const readOnly = join(dir, "read-only");
      mkdirSync(readOnly, { mode: 0o500 });
      try {
        const result = run(["connect", "http://localhost:4402/mcp"], {
          ...CONNECT_ENV,
          CASCET_TOOL_PINS: join(readOnly, "pins.json"),
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /CASCET_TOOL_PINS: cannot save tool pins to .*read-only\/pins\.json/);
        assert.doesNotMatch(result.stderr, /bridge up/);
      } finally {
        chmodSync(readOnly, 0o700);
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("connect warns at start-up when the key file is in the working directory or open to group or others", { skip: process.platform === "win32" }, () => {
    inTempDir(dir => {
      const home = join(dir, "home");
      const project = join(dir, "project");
      mkdirSync(home);
      mkdirSync(project);
      // A throwaway file, not a key: connect prints its warnings, then fails to load it.
      const key = join(project, "agent.pem");
      writeFileSync(key, "not a key\n");
      chmodSync(key, 0o644);
      const result = run(
        ["connect", "http://localhost:4402/mcp"],
        { ...CONNECT_ENV, HOME: home, CASCET_KEY_PATH: "./agent.pem", CASCET_TOOL_PINS: join(dir, "pins.json") },
        project,
      );
      assert.equal(result.status, 1);
      assert.match(result.stderr, /\[cascet\] WARNING: CASCET_KEY_PATH: the key file \S*agent\.pem is inside the working directory /);
      assert.match(
        result.stderr,
        /\[cascet\] WARNING: CASCET_KEY_PATH: the key file \S*agent\.pem is readable by group or others \(mode 0644\); run: chmod 600 \S*agent\.pem\n/,
      );
      assert.doesNotMatch(result.stderr, /bridge up/);
      assert.doesNotMatch(result.stderr, /not a key/, "never prints the key file's content");
    });
  });

  it("connect refuses a bare --accept-tool-changes and asks for the digest", () => {
    const result = run(["connect", "http://localhost:4402/mcp", "--accept-tool-changes"], CONNECT_ENV);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /--accept-tool-changes needs the sha256 of each definition you reviewed/);
  });


  it("rejects unknown commands and options", () => {
    assert.equal(run(["bogus"]).status, 1);
    const flag = run(["connect", "--allow-everything", "http://localhost:4402/mcp"]);
    assert.equal(flag.status, 1);
    assert.match(flag.stderr, /unknown option --allow-everything/);
  });
});
