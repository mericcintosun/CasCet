import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cascetConfigSchema,
  DEFAULT_FACILITATOR_URL,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  NETWORK_CASPER_MAINNET,
  type CascetConfig,
} from "@cascet/core";
import { formatTokenUnits, literalSecretWarnings, priceLines, settleFeeWarnings } from "./wrap-check.js";

const SECRET = "literal-secret-0c9e";

function config(input: Record<string, unknown>): CascetConfig {
  return cascetConfigSchema.parse({
    name: "wrap-check",
    upstream: { type: "stdio", command: "node" },
    payTo: `00${"11".repeat(32)}`,
    asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN" },
    pricing: { tools: { a: { price: "$0.01" } } },
    ...input,
  });
}

describe("literalSecretWarnings (PRODUCT-M3)", () => {
  const file = (mode: number) => ({ path: "/srv/cascet.config.json", mode: 0o100000 | mode });
  const literal = config({
    facilitator: { apiKey: SECRET },
    facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: SECRET } },
    upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: `Bearer ${SECRET}`, "X-Ref": "Bearer ${TOKEN}" } },
  });

  it("names every value written out where a secret goes, never the value, when group or others can read the file", () => {
    for (const mode of [0o644, 0o640, 0o604, 0o666]) {
      const warnings = literalSecretWarnings(literal, file(mode), "linux");
      assert.equal(warnings.length, 1, mode.toString(8));
      const [warning = ""] = warnings;
      assert.match(warning, new RegExp(`^WARNING: /srv/cascet\\.config\\.json is readable by group or others \\(mode ${mode.toString(8)}\\)`));
      assert.match(warning, /holds facilitator\.apiKey, facilitators\.self\.apiKey, upstream\.headers\.Authorization written out/);
      assert.doesNotMatch(warning, /X-Ref/, "a header that refers to the environment is fine");
      assert.match(warning, /"apiKey": "\$\{CSPR_CLOUD_TOKEN\}"/);
      assert.match(warning, /chmod 600 \/srv\/cascet\.config\.json/);
      assert.ok(!warning.includes(SECRET));
    }
  });

  it("stays quiet for a private file, for references only, without secrets, and on Windows", () => {
    assert.deepEqual(literalSecretWarnings(literal, file(0o600), "linux"), []);
    assert.deepEqual(literalSecretWarnings(literal, file(0o700), "darwin"), []);
    assert.deepEqual(literalSecretWarnings(literal, file(0o644), "win32"), []);
    const referenced = config({
      facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" },
      upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${ALLIUM_API_KEY}" } },
    });
    assert.deepEqual(literalSecretWarnings(referenced, file(0o644), "linux"), []);
    assert.deepEqual(literalSecretWarnings(config({}), file(0o644), "linux"), [], "no apiKey, no headers");
    // Only the env variables of a stdio upstream whose names look secret count.
    const stdio = config({ upstream: { type: "stdio", command: "node", env: { LOG_LEVEL: "debug", NODE_ENV: "production" } } });
    assert.deepEqual(literalSecretWarnings(stdio, file(0o644), "linux"), []);
  });

  it("names the upstream.env values of a stdio upstream that look secret and hold no reference, never their values", () => {
    const stdio = config({
      upstream: {
        type: "stdio",
        command: "node",
        env: {
          CHAINGPT_API_KEY: SECRET,
          LOG_LEVEL: "debug",
          DB_PASSWORD: SECRET,
          GITHUB_TOKEN: "${GITHUB_TOKEN}",
          aws_secret_access_key: SECRET,
          SERVICE_CREDENTIALS: `prefix-${SECRET}`,
          AUTH_HEADER: "Bearer ${UPSTREAM_TOKEN}",
        },
      },
    });
    const [warning = "", ...rest] = literalSecretWarnings(stdio, file(0o644), "linux");
    assert.deepEqual(rest, []);
    assert.match(
      warning,
      /holds upstream\.env\.CHAINGPT_API_KEY, upstream\.env\.DB_PASSWORD, upstream\.env\.aws_secret_access_key, upstream\.env\.SERVICE_CREDENTIALS written out: /,
    );
    assert.doesNotMatch(warning, /LOG_LEVEL|GITHUB_TOKEN|AUTH_HEADER/, "plain settings and references are fine");
    assert.ok(!warning.includes(SECRET), "names the fields, never the values");
    assert.deepEqual(literalSecretWarnings(stdio, file(0o600), "linux"), [], "an owner-only file");
  });

  it("quotes a path with a space in the chmod command, so it can be pasted", () => {
    const [warning = ""] = literalSecretWarnings(literal, { path: "/srv/my gateway/cascet.config.json", mode: 0o100644 }, "linux");
    assert.match(warning, /or run chmod 600 '\/srv\/my gateway\/cascet\.config\.json'\.$/);
  });
});

const WCSPR_TESTNET = "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";
const WCSPR_MAINNET = "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6";
const CX402_TESTNET = "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";

/** The official Wrapped CSPR at `tokensPerUsd`, settled by `facilitator`. */
function wcspr(tokensPerUsd: number, facilitator?: string, packageHash = WCSPR_TESTNET) {
  return { id: "wcspr", packageHash, name: "Wrapped CSPR", symbol: "WCSPR", tokensPerUsd, ...(facilitator ? { facilitator } : {}) };
}

/** CX402 (CasCet test token), settled by the self-hosted facilitator named "self". */
const cx402 = { id: "cx402", packageHash: CX402_TESTNET, name: "CasCet X402 Token", symbol: "CX402", tokensPerUsd: 50, facilitator: "self" };

const selfHosted = { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL } };
const hosted = { url: DEFAULT_FACILITATOR_URL, apiKey: "${CSPR_CLOUD_TOKEN}" };

describe("formatTokenUnits", () => {
  it("writes raw units as a plain decimal number of tokens", () => {
    assert.equal(formatTokenUnits(5_850_000_000n, 9), "5.85");
    assert.equal(formatTokenUnits(500_000_000n, 9), "0.5");
    assert.equal(formatTokenUnits(1_000_000_000n, 9), "1");
    assert.equal(formatTokenUnits(1n, 9), "0.000000001");
    assert.equal(formatTokenUnits(29_250_000_000n, 9), "29.25");
    assert.equal(formatTokenUnits(123n, 2), "1.23");
    assert.equal(formatTokenUnits(42n, 0), "42");
    assert.equal(formatTokenUnits(0n, 9), "0");
  });
});

describe("priceLines (PRODUCT-3)", () => {
  it("prints each priced tool in each token it accepts, with the raw amount and the rate", () => {
    const cfg = config({
      asset: undefined,
      assets: [wcspr(585), cx402],
      facilitator: hosted,
      facilitators: selfHosted,
      pricing: {
        tools: { get_price: { price: "$0.01" }, wcspr_only: { price: "$0.002", assets: ["wcspr"] } },
        default: { price: "$0.05" },
        freeTools: ["free_tool"],
      },
    });
    assert.deepEqual(priceLines(cfg), [
      "get_price: $0.01 = 5.85 WCSPR (5850000000 raw) at 585 tokens/USD",
      "get_price: $0.01 = 0.5 CX402 (500000000 raw) at 50 tokens/USD",
      "wcspr_only: $0.002 = 1.17 WCSPR (1170000000 raw) at 585 tokens/USD",
      "any other tool (pricing.default): $0.05 = 29.25 WCSPR (29250000000 raw) at 585 tokens/USD",
      "any other tool (pricing.default): $0.05 = 2.5 CX402 (2500000000 raw) at 50 tokens/USD",
    ]);
  });

  it("leaves out a price that rounds to nothing (the gateway refuses it at start-up) and prints nothing without prices", () => {
    const whole = config({ asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN", decimals: 0, tokensPerUsd: 1 } });
    assert.deepEqual(priceLines(whole), []);
    assert.deepEqual(priceLines(config({ pricing: { tools: {}, freeTools: ["a"] } })), []);
  });
});

describe("settleFeeWarnings (CHAIN-5)", () => {
  it("warns when a tool costs less than the gas a self-hosted facilitator spends on its settle", () => {
    const cfg = config({
      asset: wcspr(585),
      facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL },
      pricing: { tools: { cheap: { price: "$0.001" }, fine: { price: "$0.01" } } },
    });
    assert.deepEqual(settleFeeWarnings(cfg), [
      'WARNING: cheap ($0.001) costs less than settling a payment in asset "wcspr" costs in gas: about 1.46 CSPR ' +
        '($0.0025 at 585 WCSPR per USD), paid by the fee payer of facilitator "default" (not the hosted one); ' +
        "raise that price, or each paid call costs more than it earns.",
    ]);
  });

  it("stays quiet when the hosted facilitator settles, since it pays its own gas", () => {
    const cfg = config({ asset: wcspr(585), facilitator: hosted, pricing: { tools: { cheap: { price: "$0.001" } } } });
    assert.deepEqual(settleFeeWarnings(cfg), []);
  });

  it("values another token's prices at the Wrapped CSPR rate of the same config, with the gas of its own style", () => {
    const cfg = config({
      asset: undefined,
      assets: [cx402, wcspr(585)],
      facilitator: hosted,
      facilitators: selfHosted,
      pricing: {
        tools: { a: { price: "$0.001" }, b: { price: "$0.005" }, c: { price: "$0.01" }, w: { price: "$0.001", assets: ["wcspr"] } },
      },
    });
    // CX402 settles in the legacy style (about 3.02 CSPR): $0.005 is 2.925 CSPR at 585 per USD, still less.
    assert.deepEqual(settleFeeWarnings(cfg), [
      'WARNING: a ($0.001) and b ($0.005) cost less than settling a payment in asset "cx402" costs in gas: about 3.02 CSPR ' +
        '($0.0052 at 585 WCSPR per USD), paid by the fee payer of facilitator "self" (not the hosted one); ' +
        "raise those prices, or each paid call costs more than it earns.",
    ]);
  });

  it("lists pricing.default and shortens a long list", () => {
    const tools = Object.fromEntries(["t1", "t2", "t3", "t4", "t5", "t6"].map(name => [name, { price: "$0.001" }]));
    const cfg = config({
      asset: wcspr(585),
      facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL },
      pricing: { tools, default: { price: "$0.002" } },
    });
    const [warning = ""] = settleFeeWarnings(cfg);
    assert.match(warning, /^WARNING: t1 \(\$0\.001\), t2 \(\$0\.001\), t3 \(\$0\.001\), t4 \(\$0\.001\), t5 \(\$0\.001\) and 2 more cost less/);
    const fewer = config({ asset: wcspr(585), facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL }, pricing: { tools: {}, default: { price: "$0.002" } } });
    assert.match(settleFeeWarnings(fewer)[0] ?? "", /^WARNING: any other tool \(pricing\.default\) \(\$0\.002\) costs less/);
  });

  it("has nothing to compare with on testnet without Wrapped CSPR, and says so on mainnet", () => {
    const testnet = config({ asset: cx402, facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL }, facilitators: selfHosted });
    assert.deepEqual(settleFeeWarnings(testnet), [], "the CX402 quickstart stays quiet");
    const mainnet = config({
      network: NETWORK_CASPER_MAINNET,
      asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN", tokensPerUsd: 100 },
      facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL },
    });
    assert.deepEqual(settleFeeWarnings(mainnet), [
      'NOTE: settling a payment in asset "tkn" costs the fee payer of facilitator "default" (not the hosted one) about 1.46 CSPR ' +
        "of gas; no Wrapped CSPR asset in this config gives a CSPR price to compare the tool prices with, so check them by hand.",
    ]);
    const withWcspr = config({
      network: NETWORK_CASPER_MAINNET,
      asset: wcspr(585, undefined, WCSPR_MAINNET),
      facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL },
      pricing: { tools: { a: { price: "$0.01" } } },
    });
    assert.deepEqual(settleFeeWarnings(withWcspr), [], "$0.01 is 5.85 CSPR at 585 per USD, more than the gas");
  });
});
