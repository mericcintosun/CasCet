import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assetSchema, cascetConfigSchema } from "./config.js";
import { DEFAULT_FACILITATOR_URL, DEFAULT_SELF_HOSTED_FACILITATOR_URL, NETWORK_CASPER_MAINNET, NETWORK_CASPER_TESTNET } from "./constants.js";

const WCSPR_MAINNET = "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6";
const LEGACY_MAINNET = "8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41";
const NODE = "https://node.example/rpc";

/** Official mainnet Wrapped CSPR, as a seller writes it, without tokensPerUsd. */
const wcspr = { packageHash: `hash-${WCSPR_MAINNET}`, name: "Wrapped CSPR", symbol: "WCSPR", decimals: 9, version: "1" };
const cx402 = { packageHash: `hash-${LEGACY_MAINNET}`, name: "CasCet X402 Token", symbol: "CX402", decimals: 9, version: "1" };

const base = {
  name: "mainnet",
  upstream: { type: "stdio", command: "node" },
  network: NETWORK_CASPER_MAINNET,
  payTo: `00${"11".repeat(32)}`,
  pricing: { tools: { a: { price: "$0.01" } } },
};
const anchoring = { contractPackageHash: "hash-ab", keyPath: "k.pem", nodeUrl: NODE };

const parse = (input: Record<string, unknown>) => cascetConfigSchema.safeParse({ ...base, ...input });

/** The issues of a failed parse as "path: message" lines. */
function issuesOf(input: Record<string, unknown>): string[] {
  const result = parse(input);
  assert.equal(result.success, false, "expected the config to be rejected");
  return (result.error?.issues ?? []).map(issue => `${issue.path.map(String).join(".")}: ${issue.message}`);
}

describe("config on casper:casper: tokensPerUsd has no default", () => {
  it("refuses an asset without tokensPerUsd, naming the asset and the field and saying what the rate is", () => {
    const issues = issuesOf({ asset: wcspr, settlement: { nodeUrl: NODE } });
    assert.equal(issues.length, 1);
    const [issue = ""] = issues;
    assert.match(issue, /^asset\.tokensPerUsd: set tokensPerUsd of asset "wcspr" explicitly on casper:casper/);
    assert.match(issue, /fixed rate you keep by hand/);
    assert.match(issue, /tokens one US dollar buys \(for WCSPR about 1 \/ the CSPR price in USD\)/);
    assert.match(issue, /testnet demo rate of 50 does not apply on mainnet/);
  });

  it("names each asset that lacks the rate in an assets list, and only those", () => {
    const self = { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL };
    const issues = issuesOf({
      assets: [{ ...wcspr, tokensPerUsd: 650 }, { ...cx402, id: "cx402", facilitator: "self" }],
      facilitators: { self },
      settlement: { nodeUrl: NODE },
    });
    assert.deepEqual(issues.map(issue => issue.split(":")[0]), ["assets.1.tokensPerUsd"]);
    assert.match(issues[0] ?? "", /asset "cx402"/);
  });

  it("accepts any explicit rate, even the testnet demo value, and keeps it", () => {
    const explicit = cascetConfigSchema.parse({ ...base, asset: { ...wcspr, tokensPerUsd: 50 }, settlement: { nodeUrl: NODE } });
    assert.equal(explicit.asset.tokensPerUsd, 50);
    const market = cascetConfigSchema.parse({ ...base, asset: { ...wcspr, tokensPerUsd: 585.5 }, settlement: { nodeUrl: NODE } });
    assert.equal(market.asset.tokensPerUsd, 585.5);
  });

  it("still refuses a rate that is not positive", () => {
    assert.match(issuesOf({ asset: { ...wcspr, tokensPerUsd: 0 }, settlement: { nodeUrl: NODE } }).join("\n"), /^asset\.tokensPerUsd: /m);
  });

  it("keeps the testnet demo rate of 50 off mainnet", () => {
    const testnet = cascetConfigSchema.parse({ ...base, network: NETWORK_CASPER_TESTNET, asset: wcspr });
    assert.equal(testnet.asset.tokensPerUsd, 50);
    const omitted = cascetConfigSchema.parse({ ...base, network: undefined, asset: wcspr });
    assert.equal(omitted.network, NETWORK_CASPER_TESTNET);
    assert.equal(omitted.asset.tokensPerUsd, 50);
  });

  it("leaves the exported asset schema's default in place", () => {
    assert.equal(assetSchema.parse(wcspr).tokensPerUsd, 50);
  });
});

describe("config on casper:casper: the hosted facilitator needs a node for its preflight", () => {
  const priced = { ...wcspr, tokensPerUsd: 650 };

  it("refuses a hosted asset without settlement.nodeUrl or anchoring.nodeUrl, suggesting a mainnet node", () => {
    const issues = issuesOf({ asset: priced, facilitator: { apiKey: "k".repeat(40) } });
    assert.equal(issues.length, 1);
    const [issue = ""] = issues;
    assert.match(issue, /^settlement\.nodeUrl: set settlement\.nodeUrl to a mainnet Casper node's JSON-RPC URL/);
    assert.match(issue, /https:\/\/node\.mainnet\.casper\.network\/rpc/);
    assert.match(issue, /asset "wcspr"/);
  });

  it("counts a named facilitator on the hosted URL, and lists every asset it settles", () => {
    const issues = issuesOf({
      assets: [
        { ...priced, id: "a", facilitator: "cloud" },
        { ...priced, id: "b", packageHash: "33".repeat(32) },
      ],
      facilitators: { cloud: { url: `${DEFAULT_FACILITATOR_URL}/` } },
    });
    assert.equal(issues.length, 1);
    assert.match(issues[0] ?? "", /^settlement\.nodeUrl: .*\(asset "a", asset "b"\)/);
  });

  it("accepts either node, and both checks together report every problem at once", () => {
    assert.equal(parse({ asset: priced, settlement: { nodeUrl: NODE } }).success, true);
    assert.equal(parse({ asset: priced, anchoring }).success, true, "anchoring.nodeUrl is the fallback");
    const both = issuesOf({ asset: wcspr });
    assert.deepEqual(both.map(issue => issue.split(":")[0]).sort(), ["asset.tokensPerUsd", "settlement.nodeUrl"]);
  });

  it("needs no node for a self-hosted facilitator, nor off mainnet", () => {
    const self = { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL };
    assert.equal(parse({ asset: { ...cx402, tokensPerUsd: 650 }, facilitator: self }).success, true);
    assert.equal(parse({ asset: priced, facilitator: self }).success, true);
    assert.equal(parse({ network: NETWORK_CASPER_TESTNET, asset: wcspr }).success, true);
  });
});
