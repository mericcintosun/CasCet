import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cascetConfigSchema,
  DEFAULT_FACILITATOR_URL,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  facilitatorAuthorization,
  facilitatorFor,
  isKnownCep3009Asset,
  KNOWN_CEP3009_ASSETS,
  NETWORK_CASPER_MAINNET,
  normalizePackageHash,
  usdPriceToTokenUnits,
} from "@cascet/core";
import { hostedPreflightAssets } from "@cascet/gateway";
import { parseArgs } from "./args.js";
import {
  CASCET_TESTNET_X402_TOKEN,
  CSPR_CLOUD_TOKEN_REFERENCE,
  initNetwork,
  initNextSteps,
  initTemplate,
  MAINNET_STATUS,
  MAINNET_WCSPR,
  PAYTO_PLACEHOLDER,
  PUBLIC_URL_PLACEHOLDER,
  publishedCli,
} from "./init-template.js";
import { facilitatorWarnings, formatConfigIssues, literalSecretWarnings, payToWarnings, wrapWarnings } from "./wrap-check.js";

const ACCOUNT_HASH = "00" + "a1".repeat(32);
const WCSPR_TESTNET = "hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";
const CLI_VERSION = "0.1.2";

/**
 * The official Wrapped CSPR on Casper mainnet, read on-chain on 2026-12-11 with
 * read-only RPC (info_get_status, query_global_state) against
 * https://node.mainnet.casper.network/rpc at block 9872164: package 8df5d267…,
 * active contract aeda05e72070084e21677852d6b45e1a2c892f0884fb1c04cbfc62ba53d9fad1
 * (contract version 3), named keys name = "Wrapped CSPR", symbol = "WCSPR",
 * decimals = 9, chain_name = "casper:casper", and transfer_with_authorization(from,
 * to, value, valid_after, valid_before, nonce, public_key, signature): the
 * cep3009-value ABI. No named key holds an EIP-712 version; the contract code is
 * byte-identical to testnet Wrapped CSPR's (contract version 8), whose settlements
 * on 2026-11-02 signed version "1".
 */
const MAINNET_WCSPR_ON_CHAIN = {
  readOn: "2026-12-11",
  packageHash: "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
  name: "Wrapped CSPR",
  symbol: "WCSPR",
  decimals: 9,
  version: "1",
  authorization: "cep3009-value",
};

/** The mainnet template with what the seller fills in: payTo, publicUrl and the rate. */
function filledMainnet(tokensPerUsd = 667): Record<string, unknown> {
  const template = initTemplate("demo", "mainnet");
  return {
    ...template,
    payTo: ACCOUNT_HASH,
    publicUrl: "https://mcp.example.com",
    asset: { ...(template.asset as Record<string, unknown>), tokensPerUsd },
  };
}

/** Every "npx ..." command in a text, up to its subcommand. */
function npxCommands(text: string): string[] {
  return [...text.matchAll(/npx(?: -y)? \S+ \S+/g)].map(match => match[0]);
}

describe("cascet init template (M01, M41, M03)", () => {
  it("cannot be wrapped until payTo is replaced, and the error says how", () => {
    const result = cascetConfigSchema.safeParse(initTemplate("demo"));
    assert.equal(result.success, false);
    const issues = result.error?.issues ?? [];
    assert.deepEqual(issues.map(issue => issue.path.join(".")), ["payTo"]);
    assert.match(formatConfigIssues(issues), /payTo: .*run "cascet account-hash <public-key>" \(@cascet\/cli\)/);
    assert.match(PAYTO_PLACEHOLDER, /^<00 \+ your 64-hex account hash/, "asks for the account hash, not a public key");
    assert.match(PAYTO_PLACEHOLDER, /run cascet account-hash <your public key>>$/, "the command, never an unpinned npx");
  });

  it("is a coherent testnet setup once payTo is filled in", () => {
    const cfg = cascetConfigSchema.parse({ ...initTemplate("demo"), payTo: ACCOUNT_HASH });
    assert.equal(cfg.payTo, ACCOUNT_HASH);
    assert.equal(cfg.network, "casper:casper-test");
    assert.equal(cfg.facilitator.url, DEFAULT_SELF_HOSTED_FACILITATOR_URL);
    assert.equal(cfg.asset.packageHash, normalizePackageHash(CASCET_TESTNET_X402_TOKEN), "stored as bare hex");
    assert.equal(cfg.asset.authorization, "legacy-amount", "CasCet's token takes `amount`");
    assert.equal(cfg.asset.name, "CasCet X402 Token", "EIP-712 domain name of CasCet's token");
    assert.equal(cfg.asset.symbol, "CX402", "CasCet's token is never labelled WCSPR (PRODUCT-13)");
    assert.equal(cfg.asset.id, "cx402");
    assert.deepEqual(facilitatorWarnings(cfg), []);
  });

  it("is still the default: without --network it writes the testnet template", () => {
    assert.deepEqual(initTemplate("demo"), initTemplate("demo", "testnet"));
    assert.equal(initTemplate("demo").network, "casper:casper-test");
  });

  it("prints how to get the account hash and start the self-hosted facilitator", () => {
    const steps = initNextSteps("testnet", CLI_VERSION);
    assert.match(steps, /npx -y @cascet\/cli@0\.1\.2 account-hash/);
    assert.match(steps, /pnpm --filter @cascet\/e2e facilitator/);
    assert.match(steps, /CASCET_FACILITATOR_KEY=/);
    assert.match(steps, /CX402 \(CasCet test token\)/);
    assert.ok(steps.includes(WCSPR_TESTNET), "names the CEP-3009 token the hosted facilitator can settle");
    assert.match(steps, /npx -y @cascet\/cli@0\.1\.2 init --network mainnet/, "points at the mainnet template");
    assert.deepEqual(
      npxCommands(steps),
      ["account-hash", "wrap", "init"].map(command => `npx -y @cascet/cli@0.1.2 ${command}`),
      "every command runs the published CLI at the exact version",
    );
  });
});

describe("cascet init --network mainnet (ENG-4, PRODUCT-6)", () => {
  it("writes the official Wrapped CSPR with the EIP-712 name and version its contract has (read 2026-12-11)", () => {
    const asset = initTemplate("demo", "mainnet").asset as Record<string, unknown>;
    assert.equal(MAINNET_WCSPR_ON_CHAIN.readOn, "2026-12-11");
    assert.deepEqual(asset, {
      packageHash: `hash-${MAINNET_WCSPR_ON_CHAIN.packageHash}`,
      name: MAINNET_WCSPR_ON_CHAIN.name,
      symbol: MAINNET_WCSPR_ON_CHAIN.symbol,
      decimals: MAINNET_WCSPR_ON_CHAIN.decimals,
      version: MAINNET_WCSPR_ON_CHAIN.version,
      authorization: MAINNET_WCSPR_ON_CHAIN.authorization,
    });
    assert.deepEqual(KNOWN_CEP3009_ASSETS[NETWORK_CASPER_MAINNET], [MAINNET_WCSPR_ON_CHAIN.packageHash]);
    assert.notEqual(asset, MAINNET_WCSPR, "a copy: the template never hands out the frozen constant");
  });

  it("leaves tokensPerUsd out, so the seller sets the rate", () => {
    const template = initTemplate("demo", "mainnet");
    assert.equal(Object.hasOwn(template.asset as object, "tokensPerUsd"), false);
    assert.doesNotMatch(JSON.stringify(template), /tokensPerUsd/);
  });

  it("settles through the hosted facilitator, with the CSPR.cloud token read from CSPR_CLOUD_TOKEN, and checks on a mainnet node", () => {
    const template = initTemplate("demo", "mainnet");
    assert.equal(template.network, "casper:casper");
    assert.deepEqual(template.facilitator, { url: DEFAULT_FACILITATOR_URL, apiKey: "${CSPR_CLOUD_TOKEN}", authScheme: "raw" });
    assert.deepEqual(template.settlement, { nodeUrl: "https://node.mainnet.casper.network/rpc" });
    assert.match(JSON.stringify(template, null, 2), /"apiKey": "\$\{CSPR_CLOUD_TOKEN\}"/, "written as a reference, never a token");
  });

  it("names the variable that cascet wrap's warning about a written-out secret names (one name for the token)", () => {
    assert.equal(CSPR_CLOUD_TOKEN_REFERENCE, "${CSPR_CLOUD_TOKEN}");
    const cfg = cascetConfigSchema.parse({
      ...filledMainnet(),
      facilitator: { url: DEFAULT_FACILITATOR_URL, apiKey: "written-out-token", authScheme: "raw" },
    });
    const [warning] = literalSecretWarnings(cfg, { path: "cascet.config.json", mode: 0o100644 }, "linux");
    assert.ok(warning?.includes(`"apiKey": "${CSPR_CLOUD_TOKEN_REFERENCE}"`), warning);
    assert.equal((initTemplate("demo", "mainnet").facilitator as Record<string, unknown>).apiKey, CSPR_CLOUD_TOKEN_REFERENCE);
  });

  it("cannot be wrapped until payTo and publicUrl are replaced", () => {
    const result = cascetConfigSchema.safeParse(initTemplate("demo", "mainnet"));
    assert.equal(result.success, false);
    const issues = result.error?.issues ?? [];
    assert.deepEqual(issues.map(issue => issue.path.join(".")), ["payTo", "publicUrl"]);
    assert.match(formatConfigIssues(issues), /publicUrl: .* is not a public URL: use scheme:\/\/host\[:port\]/);
    assert.match(PUBLIC_URL_PLACEHOLDER, /^<the https origin buyers reach this gateway at/);
    const withPublicUrl = cascetConfigSchema.safeParse({ ...initTemplate("demo", "mainnet"), publicUrl: "https://mcp.example.com" });
    assert.deepEqual(withPublicUrl.error?.issues.map(issue => issue.path.join(".")), ["payTo"]);
  });

  it("is a coherent mainnet setup once payTo, publicUrl and tokensPerUsd are filled in", () => {
    const cfg = cascetConfigSchema.parse(filledMainnet());
    assert.equal(cfg.network, "casper:casper");
    assert.equal(cfg.publicUrl, "https://mcp.example.com");
    assert.equal(cfg.asset.packageHash, MAINNET_WCSPR_ON_CHAIN.packageHash);
    assert.ok(isKnownCep3009Asset(cfg.network, cfg.asset.packageHash));
    assert.equal(cfg.asset.authorization, "cep3009-value");
    assert.equal(cfg.asset.id, "wcspr");
    assert.equal(cfg.facilitator.url, DEFAULT_FACILITATOR_URL);
    assert.equal(facilitatorAuthorization(facilitatorFor(cfg, cfg.asset)), "${CSPR_CLOUD_TOKEN}");
    assert.equal(cfg.settlement.nodeUrl, "https://node.mainnet.casper.network/rpc");
    assert.deepEqual(hostedPreflightAssets(cfg).map(asset => asset.id), ["wcspr"], "the on-chain preflight is on");
    assert.deepEqual(wrapWarnings(cfg), []);
    // $0.01 at 667 WCSPR per USD is 6.67 WCSPR.
    assert.equal(usdPriceToTokenUnits(cfg.pricing.tools["my_tool"]!.price, cfg.asset), 6_670_000_000n);
  });

  it("prints next steps that use only the published CLI at the exact version", () => {
    const steps = initNextSteps("mainnet", CLI_VERSION);
    assert.deepEqual(
      npxCommands(steps),
      ["account-hash", "wrap", "connect"].map(command => `npx -y @cascet/cli@0.1.2 ${command}`),
    );
    for (const repoOnly of [/pnpm/, /checkout/i, /git clone/, /github\.com/, /@cascet\/e2e/, /CASCET_FACILITATOR_KEY/]) {
      assert.doesNotMatch(steps, repoOnly);
    }
    assert.match(steps, /"tokensPerUsd"[\s\S]*1 \/ the CSPR price/);
    assert.match(steps, /read from the CSPR_CLOUD_TOKEN\s+environment variable \("\$\{CSPR_CLOUD_TOKEN\}"\)/);
    assert.doesNotMatch(steps, /CSPR_CLOUD_KEY/);
    assert.ok(steps.includes(MAINNET_STATUS.join("\n")), "says where the mainnet path stands, dated");
    assert.match(steps, /^ {2}As of 2026-12-11 no official Wrapped CSPR payment has settled on mainnet through CasCet;/m);
    assert.match(steps, /in raw units \(1 WCSPR is\s+1000000000\): at 667 WCSPR per USD a \$0\.01 call is 6670000000/);
    assert.match(steps, /"publicUrl"/);
    assert.match(steps, /CASCET_NETWORK=casper:casper/);
    assert.ok(steps.includes(`CASCET_ALLOWED_ASSETS=hash-${MAINNET_WCSPR_ON_CHAIN.packageHash}`));
    assert.doesNotMatch(steps, /8dd4f1aa/, "never CasCet's own mainnet token");
  });

  it("pins the exact version, and without one falls back to the bare cascet command, never an unpinned package", () => {
    assert.equal(publishedCli("0.1.2"), "npx -y @cascet/cli@0.1.2");
    assert.equal(publishedCli("1.0.0-rc.1"), "npx -y @cascet/cli@1.0.0-rc.1");
    for (const notExact of ["unknown", "^0.1.2", "latest", "0.1", ""]) {
      assert.equal(publishedCli(notExact), "cascet", notExact);
    }
  });
});

describe("initNetwork (cascet init --network)", () => {
  const network = (...argv: string[]) => initNetwork(parseArgs(["init", ...argv]).flags);

  it("defaults to testnet and takes mainnet or testnet, as --network=<value> or --network <value>", () => {
    assert.equal(network(), "testnet");
    assert.equal(network("--network=mainnet"), "mainnet");
    assert.equal(network("--network", "mainnet"), "mainnet");
    assert.equal(network("--network", "testnet"), "testnet");
    assert.deepEqual(parseArgs(["init", "--network", "mainnet", "my-server"]).positionals, ["my-server"]);
    assert.deepEqual(parseArgs(["init", "my-server", "--network", "mainnet"]).positionals, ["my-server"]);
  });

  it("refuses a missing or unknown network and says what to use", () => {
    assert.throws(() => network("--network"), /--network needs a value: use --network mainnet or --network testnet/);
    assert.throws(() => network("--network", "--help"), /--network needs a value/);
    for (const value of ["main", "Mainnet", "casper:casper", "", "mainnet,testnet"]) {
      assert.throws(() => network(`--network=${value}`), /--network must be "mainnet" or "testnet"; got "/, value);
    }
    assert.throws(() => network("--network=mainnet", "--network=testnet"), /got "mainnet,testnet"/);
  });
});

describe("facilitatorWarnings (M03)", () => {
  const base = { network: "casper:casper-test", asset: { packageHash: CASCET_TESTNET_X402_TOKEN } };

  it("warns when the hosted facilitator is paired with a token it cannot settle", () => {
    const warnings = facilitatorWarnings({ ...base, facilitator: { url: `${DEFAULT_FACILITATOR_URL}/`, apiKey: "token" } } as never);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0] ?? "", /only settles CEP-3009 tokens.*User error: 64658/);
  });

  it("asks for an access token on the hosted facilitator", () => {
    const warnings = facilitatorWarnings({
      network: "casper:casper-test",
      asset: { packageHash: WCSPR_TESTNET },
      facilitator: { url: DEFAULT_FACILITATOR_URL },
    } as never);
    assert.deepEqual(warnings, ["WARNING: the hosted facilitator needs a CSPR.cloud access token in facilitator.apiKey."]);
  });

  it("is quiet for the official Wrapped CSPR with a token, and for other facilitators", () => {
    assert.deepEqual(
      facilitatorWarnings({ network: "casper:casper-test", asset: { packageHash: WCSPR_TESTNET }, facilitator: { url: DEFAULT_FACILITATOR_URL, apiKey: "t" } } as never),
      [],
    );
    assert.deepEqual(facilitatorWarnings({ ...base, facilitator: { url: "http://127.0.0.1:4501" } } as never), []);
  });

  it("checks each asset against its own facilitator", () => {
    const cfg = cascetConfigSchema.parse({
      ...initTemplate("demo"),
      payTo: ACCOUNT_HASH,
      asset: undefined,
      assets: [
        { id: "cascet", packageHash: CASCET_TESTNET_X402_TOKEN, name: "CasCet X402 Token", symbol: "CX402" },
        { packageHash: `hash-${"ab".repeat(32)}`, name: "Other", symbol: "OTH", facilitator: "cloud" },
      ],
      facilitators: { cloud: { url: DEFAULT_FACILITATOR_URL } },
    });
    const warnings = facilitatorWarnings(cfg);
    assert.equal(warnings.length, 2, warnings.join("\n"));
    assert.match(warnings[0] ?? "", /^WARNING: facilitators\.cloud\.url is the hosted facilitator .*asset abab/);
    assert.equal(warnings[1], "WARNING: the hosted facilitator needs a CSPR.cloud access token in facilitators.cloud.apiKey.");
  });
});

describe("payToWarnings (contract-package payees)", () => {
  const PACKAGE = "c3".repeat(32);

  it("warns when payTo is a contract package, which no facilitator can settle today", () => {
    const cfg = cascetConfigSchema.parse({ ...initTemplate("demo"), payTo: `hash-${PACKAGE}` });
    assert.equal(cfg.payTo, `01${PACKAGE}`, "the schema still accepts the shared contract-package form");
    const warnings = payToWarnings(cfg);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0] ?? "", /is a contract package .*credited to an account nobody controls.*CasCet buyers refuse/);
    assert.match(warnings[0] ?? "", /Use your account hash \(run "cascet account-hash <public-key>"\)/);
    assert.deepEqual(wrapWarnings(cfg), warnings, "wrap prints it (the template's facilitator is fine)");
  });

  it("is quiet for an account hash", () => {
    const cfg = cascetConfigSchema.parse({ ...initTemplate("demo"), payTo: `account-hash-${"a1".repeat(32)}` });
    assert.deepEqual(payToWarnings(cfg), []);
    assert.deepEqual(wrapWarnings(cfg), []);
  });
});
