import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  cascetConfigSchema,
  EnvReferenceError,
  facilitatorAuthorization,
  facilitatorFor,
  isOfficialWcspr,
  NETWORK_CASPER_MAINNET,
  resolveConfigEnv,
} from "@cascet/core";
import { CASPER_MAINNET_NODE_URL, CSPR_CLOUD_TOKEN_REFERENCE, initTemplate, MAINNET_WCSPR } from "./init-template.js";
import { formatConfigIssues, literalSecretWarnings, priceLines, settleFeeWarnings, wrapWarnings } from "./wrap-check.js";

/**
 * The mainnet setups a seller starts from (`cascet init --network mainnet` and
 * examples/wrap-third-party/cascet.mainnet-wcspr.config.json) against the
 * mainnet guards of the config and of `cascet wrap`: an explicit tokensPerUsd
 * on casper:casper, a node for the hosted facilitator's preflight, `${NAME}`
 * references resolved when the gateway starts, and the warning about a secret
 * written out in a config file others can read.
 */

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
/** tsx's loader by URL, so the CLI also starts from a temporary working directory. */
const TSX = import.meta.resolve("tsx");
const ACCOUNT_HASH = `00${"a1".repeat(32)}`;
const PUBLIC_URL = "https://mcp.example.com";
/** Stands for a CSPR.cloud access token written out in the file; not a token. */
const LITERAL_KEY = "literal-cspr-cloud-key-5e0b";

type Json = Record<string, any>;

const mainnetExample = (): Json =>
  JSON.parse(
    readFileSync(new URL("../../../examples/wrap-third-party/cascet.mainnet-wcspr.config.json", import.meta.url), "utf8"),
  ) as Json;

/** What every seller fills in: the payTo account hash and the HTTPS origin buyers reach. */
const withSeller = (config: Json): Json => ({ ...config, payTo: ACCOUNT_HASH, publicUrl: PUBLIC_URL });

/**
 * The rate every seller sets by hand: how many WCSPR make 1 USD (1 / the CSPR
 * price in USD). Neither the example nor the template ships one.
 */
const withRate = (config: Json, tokensPerUsd: number): Json => ({ ...config, asset: { ...(config.asset as Json), tokensPerUsd } });

/** The example as a seller fills it in, at 673 WCSPR per USD (the CSPR price of 2026-12-11). */
const filledExample = (): Json => withRate(withSeller(mainnetExample()), 673);

const issuesOf = (config: unknown) => cascetConfigSchema.safeParse(config).error?.issues ?? [];
const pathsOf = (config: unknown) => issuesOf(config).map(issue => issue.path.join("."));

/** Run `cascet <args>` (through tsx) in `cwd` with only PATH and HOME plus `env`. */
function run(args: string[], cwd: string, env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, ["--import", TSX, CLI, ...args], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Run `body` in a new temporary directory, removed afterwards. */
function inTempDir(body: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "cascet-mainnet-setup-"));
  try {
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("examples/wrap-third-party/cascet.mainnet-wcspr.config.json against the mainnet guards", () => {
  it("parses once payTo, publicUrl and tokensPerUsd are filled in, and reads the CSPR.cloud token from CSPR_CLOUD_TOKEN at start-up", () => {
    const cfg = cascetConfigSchema.parse(filledExample());
    assert.equal(cfg.network, NETWORK_CASPER_MAINNET);
    assert.ok(isOfficialWcspr(cfg.network, cfg.asset.packageHash), "the official Wrapped CSPR");
    assert.equal(cfg.asset.symbol, "WCSPR");
    assert.equal(cfg.asset.tokensPerUsd, 673, "the rate the seller set");
    assert.equal(cfg.settlement.nodeUrl, CASPER_MAINNET_NODE_URL, "a node for the hosted facilitator's preflight");
    assert.equal(cfg.facilitator.apiKey, CSPR_CLOUD_TOKEN_REFERENCE, "the parsed config keeps the reference");
    assert.deepEqual(priceLines(cfg), [
      "echo: $0.01 = 6.73 WCSPR (6730000000 raw) at 673 tokens/USD",
      "get-sum: $0.02 = 13.46 WCSPR (13460000000 raw) at 673 tokens/USD",
      "trigger-long-running-operation: $0.05 = 33.65 WCSPR (33650000000 raw) at 673 tokens/USD",
    ]);
    assert.deepEqual(wrapWarnings(cfg), []);
    assert.deepEqual(settleFeeWarnings(cfg), [], "the hosted facilitator's fee payer pays the settle gas");
    assert.deepEqual(
      literalSecretWarnings(cfg, { path: "cascet.mainnet-wcspr.config.json", mode: 0o100644 }, "linux"),
      [],
      "a reference is no secret, even in a file others can read",
    );

    const resolved = resolveConfigEnv(cfg, { CSPR_CLOUD_TOKEN: "cspr-cloud-access-token" });
    assert.equal(facilitatorAuthorization(facilitatorFor(resolved, resolved.asset)), "cspr-cloud-access-token", "sent raw");
    assert.throws(
      () => resolveConfigEnv(cfg, {}),
      (err: unknown) =>
        err instanceof EnvReferenceError &&
        err.message ===
          "environment variable CSPR_CLOUD_TOKEN is not set or is empty: facilitator.apiKey refers to it, so set it in the gateway's environment",
    );
  });

  it("is refused without settlement.nodeUrl, with a message naming the node it uses", () => {
    const { settlement: _settlement, ...withoutNode } = filledExample();
    const issues = issuesOf(withoutNode);
    assert.deepEqual(issues.map(issue => issue.path.join(".")), ["settlement.nodeUrl"]);
    assert.match(issues[0]?.message ?? "", /^set settlement\.nodeUrl to a mainnet Casper node's JSON-RPC URL/);
    assert.ok(issues[0]?.message.includes(`(such as ${CASPER_MAINNET_NODE_URL})`), issues[0]?.message);
    assert.match(issues[0]?.message ?? "", /\(asset "wcspr"\) on-chain before it runs the tool$/);
  });

  it("ships no rate: it is refused until the seller sets tokensPerUsd, with the message that says to set it by hand", () => {
    assert.equal((mainnetExample().asset as Json).tokensPerUsd, undefined, "a rate in the file would go stale");
    assert.deepEqual(pathsOf(mainnetExample()), ["payTo", "publicUrl"], "the placeholders first");
    const issues = issuesOf(withSeller(mainnetExample()));
    assert.deepEqual(issues.map(issue => issue.path.join(".")), ["asset.tokensPerUsd"], "then the missing rate");
    assert.match(
      formatConfigIssues(issues),
      /^ {2}- asset\.tokensPerUsd: set tokensPerUsd of asset "wcspr" explicitly on casper:casper: it is a fixed rate you keep by hand, .*the testnet demo rate of 50 does not apply on mainnet$/,
    );
  });

  it("parses with the CSPR.cloud token written out, and wrap warns when the file is open to group or others", () => {
    const config = filledExample();
    const cfg = cascetConfigSchema.parse({ ...config, facilitator: { ...(config.facilitator as Json), apiKey: LITERAL_KEY } });
    const resolved = resolveConfigEnv(cfg, {});
    assert.equal(facilitatorAuthorization(facilitatorFor(resolved, resolved.asset)), LITERAL_KEY, "a literal needs no environment");

    const path = "/srv/cascet/cascet.config.json";
    const warnings = literalSecretWarnings(cfg, { path, mode: 0o100644 }, "linux");
    assert.equal(warnings.length, 1);
    assert.match(
      warnings[0] ?? "",
      /^WARNING: \/srv\/cascet\/cascet\.config\.json is readable by group or others \(mode 644\) and holds facilitator\.apiKey written out: /,
    );
    assert.ok(!warnings[0]?.includes(LITERAL_KEY), "names the field, never the value");
    assert.deepEqual(literalSecretWarnings(cfg, { path, mode: 0o100600 }, "linux"), [], "an owner-only file");
    assert.deepEqual(literalSecretWarnings(cfg, { path, mode: 0o100644 }, "win32"), [], "no mode bits to check on Windows");
  });

  it("cascet wrap prints its prices and the warning, then stops at an unset variable", { skip: process.platform === "win32" }, () => {
    inTempDir(dir => {
      const config = filledExample();
      const path = join(dir, "cascet.config.json");
      writeFileSync(
        path,
        JSON.stringify({
          ...config,
          // Resolved when the gateway starts, before anything is sent to the facilitator: the start stops here.
          upstream: { ...(config.upstream as Json), env: { STOP_HERE: "${CASCET_TEST_UNSET_VARIABLE}" } },
          facilitator: { ...(config.facilitator as Json), apiKey: LITERAL_KEY },
        }),
      );
      chmodSync(path, 0o644);
      const result = run(["wrap"], dir);
      assert.equal(result.status, 1, result.stderr);
      assert.ok(result.stdout.includes("[cascet]   echo: $0.01 = 6.73 WCSPR (6730000000 raw) at 673 tokens/USD\n"), result.stdout);
      assert.match(
        result.stderr,
        /\[cascet\] WARNING: \S*cascet\.config\.json is readable by group or others \(mode 644\) and holds facilitator\.apiKey written out/,
      );
      assert.match(
        result.stderr,
        /❌ environment variable CASCET_TEST_UNSET_VARIABLE is not set or is empty: upstream\.env\.STOP_HERE refers to it/,
      );
      assert.doesNotMatch(result.stderr, /costs less than settling/, "no fee warning: the hosted facilitator pays the gas");
      assert.ok(!`${result.stdout}${result.stderr}`.includes(LITERAL_KEY), "the key never appears in the output");
    });
  });
});

describe("cascet init --network mainnet against the mainnet guards", () => {
  /** The template with the seller's payTo, publicUrl and rate filled in. */
  const filledTemplate = (): Json => {
    const template = withSeller(initTemplate("demo", "mainnet"));
    return { ...template, asset: { ...(template.asset as Json), tokensPerUsd: 667 } };
  };

  it("is refused as written, then for the rate it leaves out, and parses once the seller sets payTo, publicUrl and tokensPerUsd", () => {
    assert.deepEqual(pathsOf(initTemplate("demo", "mainnet")), ["payTo", "publicUrl"], "the placeholders");
    const rate = issuesOf(withSeller(initTemplate("demo", "mainnet")));
    assert.deepEqual(rate.map(issue => issue.path.join(".")), ["asset.tokensPerUsd"], "then the missing rate");
    assert.match(rate[0]?.message ?? "", /^set tokensPerUsd of asset "wcspr" explicitly on casper:casper: /);

    const cfg = cascetConfigSchema.parse(filledTemplate());
    assert.equal(cfg.asset.tokensPerUsd, 667);
    assert.deepEqual(priceLines(cfg), ["my_tool: $0.01 = 6.67 WCSPR (6670000000 raw) at 667 tokens/USD"]);
    assert.deepEqual(wrapWarnings(cfg), []);
    assert.deepEqual(settleFeeWarnings(cfg), []);
    assert.deepEqual(literalSecretWarnings(cfg, { path: "cascet.config.json", mode: 0o100644 }, "linux"), []);
  });

  it("needs CSPR_CLOUD_TOKEN in the gateway's environment, and sends it raw to the hosted facilitator", () => {
    const cfg = cascetConfigSchema.parse(filledTemplate());
    for (const env of [{}, { CSPR_CLOUD_TOKEN: "" }, { CSPR_CLOUD_KEY: "cspr-cloud-access-token" }]) {
      assert.throws(
        () => resolveConfigEnv(cfg, env),
        /^EnvReferenceError: environment variable CSPR_CLOUD_TOKEN is not set or is empty: facilitator\.apiKey refers to it, so set it in the gateway's environment$/,
      );
    }
    const resolved = resolveConfigEnv(cfg, { CSPR_CLOUD_TOKEN: "cspr-cloud-access-token" });
    assert.equal(facilitatorAuthorization(facilitatorFor(resolved, resolved.asset)), "cspr-cloud-access-token");
    assert.equal(cfg.facilitator.apiKey, CSPR_CLOUD_TOKEN_REFERENCE, "resolving leaves the parsed config as written");
  });

  it("writes the token, node and key reference the guards expect", () => {
    assert.ok(isOfficialWcspr(NETWORK_CASPER_MAINNET, MAINNET_WCSPR.packageHash), "the official Wrapped CSPR, never CasCet's own token");
    const { settlement: _settlement, ...withoutNode } = filledTemplate();
    const issues = issuesOf(withoutNode);
    assert.deepEqual(issues.map(issue => issue.path.join(".")), ["settlement.nodeUrl"]);
    assert.ok(issues[0]?.message.includes(`(such as ${CASPER_MAINNET_NODE_URL})`), "the refusal suggests the template's node");
  });

  it("cascet wrap refuses what init wrote until the seller fills it in, then needs CSPR_CLOUD_TOKEN", () => {
    inTempDir(dir => {
      const init = run(["init", "--network", "mainnet", "demo"], dir);
      assert.equal(init.status, 0, init.stderr);
      const path = join(dir, "cascet.config.json");
      const written = JSON.parse(readFileSync(path, "utf8")) as Json;

      const asWritten = run(["wrap"], dir);
      assert.equal(asWritten.status, 1);
      assert.match(asWritten.stderr, /invalid config \S*cascet\.config\.json:\n {2}- payTo: .*\n {2}- publicUrl: /);

      writeFileSync(path, JSON.stringify(withSeller(written), null, 2));
      const withoutRate = run(["wrap"], dir);
      assert.equal(withoutRate.status, 1);
      assert.match(withoutRate.stderr, /\n {2}- asset\.tokensPerUsd: set tokensPerUsd of asset "wcspr" explicitly on casper:casper: /);

      writeFileSync(path, JSON.stringify({ ...withSeller(written), asset: { ...(written.asset as Json), tokensPerUsd: 667 } }, null, 2));
      // CSPR_CLOUD_TOKEN is not set: the start stops before anything is sent to the hosted facilitator.
      const withoutKey = run(["wrap"], dir);
      assert.equal(withoutKey.status, 1);
      assert.ok(withoutKey.stdout.includes("[cascet]   my_tool: $0.01 = 6.67 WCSPR (6670000000 raw) at 667 tokens/USD\n"), withoutKey.stdout);
      assert.match(
        withoutKey.stderr,
        /❌ environment variable CSPR_CLOUD_TOKEN is not set or is empty: facilitator\.apiKey refers to it, so set it in the gateway's environment/,
      );
      assert.doesNotMatch(withoutKey.stderr, /WARNING/, "the key is a reference, and the hosted facilitator pays the gas");
    });
  });
});
