import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cascetConfigSchema,
  DEFAULT_FACILITATOR_URL,
  facilitatorAuthorization,
  facilitatorFor,
  isKnownCep3009Asset,
  usdPriceToTokenUnits,
} from "@cascet/core";
import { hostedPreflightAssets } from "@cascet/gateway";
import { initTemplate } from "./init-template.js";
import { wrapWarnings } from "./wrap-check.js";

const example = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../../examples/wrap-third-party/${file}`, import.meta.url), "utf8")) as Record<string, any>;

/**
 * The rate of cascet.mainnet-wcspr.config.json: tokensPerUsd = 1 / the CSPR price
 * in USD (1 WCSPR = 1 CSPR). On 2026-12-11 CoinGecko's simple/price gave
 * $0.00148684 per CSPR (last updated 01:00:57 UTC): 1 / 0.00148684 = 672.57,
 * rounded to 673. Kraken's CSPRUSD last trade was $0.0014775 (677) and its 24 h
 * average $0.00149317 (670). Re-rate it when the CSPR price moves.
 */
const MAINNET_RATE = { readOn: "2026-12-11", usdPerCspr: 0.00148684, tokensPerUsd: 673 };

describe("examples/wrap-third-party/cascet.mainnet-wcspr.config.json", () => {
  const mainnet = example("cascet.mainnet-wcspr.config.json");
  const filled = { ...mainnet, payTo: `00${"ab".repeat(32)}`, publicUrl: "https://mcp.example.com" };

  it("ships placeholders that wrap refuses, never a key or an account", () => {
    assert.equal(mainnet.payTo, "REPLACE_WITH_00_PLUS_YOUR_ACCOUNT_HASH");
    assert.equal(mainnet.publicUrl, "REPLACE_WITH_YOUR_PUBLIC_HTTPS_ORIGIN");
    assert.equal(mainnet.facilitator.apiKey, "${CSPR_CLOUD_KEY}", "a reference to the environment, not a key");
    const result = cascetConfigSchema.safeParse(mainnet);
    assert.deepEqual(result.error?.issues.map(issue => issue.path.join(".")), ["payTo", "publicUrl"]);
  });

  it("sells in the official Wrapped CSPR through the hosted facilitator, as cascet init --network mainnet does", () => {
    const template = initTemplate("demo", "mainnet");
    const { tokensPerUsd: _rate, ...asset } = mainnet.asset;
    assert.deepEqual(asset, template.asset, "the same token, EIP-712 name and version as the init template");
    assert.deepEqual(mainnet.facilitator, template.facilitator);
    assert.deepEqual(mainnet.settlement, template.settlement);
    assert.equal(mainnet.anchoring, undefined, "anchoring stays off on mainnet");

    const cfg = cascetConfigSchema.parse(filled);
    assert.equal(cfg.network, "casper:casper");
    assert.ok(isKnownCep3009Asset(cfg.network, cfg.asset.packageHash));
    assert.equal(cfg.asset.authorization, "cep3009-value");
    assert.equal(cfg.facilitator.url, DEFAULT_FACILITATOR_URL);
    assert.equal(facilitatorAuthorization(facilitatorFor(cfg, cfg.asset)), "${CSPR_CLOUD_KEY}");
    assert.equal(cfg.settlement.nodeUrl, "https://node.mainnet.casper.network/rpc");
    assert.deepEqual(hostedPreflightAssets(cfg).map(entry => entry.id), ["wcspr"], "the on-chain preflight is on");
    assert.deepEqual(wrapWarnings(cfg), []);
  });

  it("sets an explicit rate, from the CSPR price of 2026-12-11", () => {
    assert.equal(MAINNET_RATE.readOn, "2026-12-11");
    assert.equal(mainnet.asset.tokensPerUsd, MAINNET_RATE.tokensPerUsd, "explicit: never the schema's testnet default of 50");
    assert.equal(Math.round(1 / MAINNET_RATE.usdPerCspr), MAINNET_RATE.tokensPerUsd);
    const cfg = cascetConfigSchema.parse(filled);
    const raw = (tool: string) => usdPriceToTokenUnits(cfg.pricing.tools[tool]!.price, cfg.asset);
    assert.equal(raw("echo"), 6_730_000_000n, "$0.01 = 6.73 WCSPR");
    assert.equal(raw("get-sum"), 13_460_000_000n, "$0.02 = 13.46 WCSPR");
    assert.equal(raw("trigger-long-running-operation"), 33_650_000_000n, "$0.05 = 33.65 WCSPR");
  });

  it("serves the same upstream and tools as the other examples, on its own port", () => {
    const testnet = example("cascet.wcspr.config.json");
    const legacy = example("cascet.config.json");
    assert.deepEqual(mainnet.upstream, testnet.upstream);
    assert.deepEqual(Object.keys(mainnet.pricing.tools), Object.keys(testnet.pricing.tools));
    assert.deepEqual(mainnet.pricing.freeTools, testnet.pricing.freeTools);
    assert.equal(mainnet.pricing.tools["trigger-long-running-operation"].settleBeforeExecute, true);
    assert.equal(new Set([mainnet.port, testnet.port, legacy.port]).size, 3);
  });
});
