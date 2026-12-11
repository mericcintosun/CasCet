import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_FACILITATOR_URL,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  cascetConfigSchema,
  isKnownCep3009Asset,
  isLegacyAmountToken,
  usdPriceToTokenUnits,
} from "@cascet/core";
import { readConnectPrefill, readConnectStart } from "./connect-config";
import { readGatewayPrices } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS } from "./gateways";
import {
  BUYER_SESSION_CALLS,
  CX402_HASH,
  FACILITATOR_URLS,
  SETUP_TOKENS,
  TESTNET_NODE_URL,
  buyerSetupHref,
  formatUtcDate,
  initialSetupForm,
  liveRateFor,
  liveRatesOf,
  readPublicUrl,
  readTokensPerUsd,
  sellerConfig,
  settlementPreset,
  type LiveRates,
} from "./sell-setup";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const livePrices = (pricing: unknown = fixture("public-test-gateway.pricing.json")) =>
  readGatewayPrices(PUBLIC_TEST_GATEWAY, fixture("public-test-gateway.x402.json"), pricing, new Date("2026-12-11T12:00:00Z"));

const TEST_WCSPR = OFFICIAL_WCSPR["casper:casper-test"];
const LIVE: LiveRates = { asOf: "2026-12-11T00:59:13.181Z", tokensPerUsd: { [TEST_WCSPR]: "585", [CX402_HASH]: "50" } };
const PAY_TO = `00${"ab".repeat(32)}`;

test("the self-hosted setup fills in CX402, labelled as CasCet's test token and never as WCSPR", () => {
  const token = SETUP_TOKENS["self-hosted"];
  assert.equal(token.packageHash, "hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3");
  assert.equal(token.symbol, "CX402");
  assert.equal(token.label, TOKEN_LABELS.cx402);
  assert.equal(token.label, "CX402 (CasCet test token)");
  assert.ok(!`${token.symbol} ${token.label} ${token.name}`.includes("WCSPR"));
  // Its transfer_with_authorization takes `amount`: only the self-hosted facilitator settles it.
  assert.ok(isLegacyAmountToken(CX402_HASH));
  assert.equal(FACILITATOR_URLS["self-hosted"], DEFAULT_SELF_HOSTED_FACILITATOR_URL);
});

test("the hosted setup fills in the official test Wrapped CSPR, which the hosted facilitator settles", () => {
  const token = SETUP_TOKENS.hosted;
  assert.equal(token.packageHash, `hash-${TEST_WCSPR}`);
  assert.equal(token.name, "Wrapped CSPR");
  assert.equal(token.symbol, "WCSPR");
  assert.equal(token.label, TOKEN_LABELS.wcsprTestnet);
  assert.ok(isKnownCep3009Asset("casper:casper-test", TEST_WCSPR));
  assert.equal(FACILITATOR_URLS.hosted, DEFAULT_FACILITATOR_URL);
});

test("the token names are the on-chain names the public test gateway signs over", () => {
  const discovery = fixture("public-test-gateway.x402.json");
  const extraName = (hash: string) =>
    discovery.items[0].accepts.find((a: { asset: string }) => a.asset === hash)?.extra?.name as string | undefined;
  assert.equal(extraName(CX402_HASH), SETUP_TOKENS["self-hosted"].name);
  assert.equal(extraName(TEST_WCSPR), SETUP_TOKENS.hosted.name);
});

test("live rates come from the public test gateway's prices: 585 test WCSPR and 50 CX402 per dollar on 2026-12-11", () => {
  assert.deepEqual(liveRatesOf(livePrices()), LIVE);
});

test("there is no live rate without the gateway's prices or without their USD prices", () => {
  assert.equal(liveRatesOf(null), null);
  // /pricing unreadable: token amounts but no USD prices, so no rate can be implied.
  assert.equal(liveRatesOf(livePrices(null)), null);
});

test("liveRateFor takes bare or hash- package hashes, in any case", () => {
  assert.equal(liveRateFor(LIVE, TEST_WCSPR), "585");
  assert.equal(liveRateFor(LIVE, `hash-${TEST_WCSPR.toUpperCase()}`), "585");
  assert.equal(liveRateFor(LIVE, SETUP_TOKENS["self-hosted"].packageHash), "50");
  assert.equal(liveRateFor(LIVE, "ff".repeat(32)), null);
  assert.equal(liveRateFor(LIVE, "constructor"), null);
  assert.equal(liveRateFor(null, TEST_WCSPR), null);
});

test("each setup prefills its token's live rate, and a blank rate when there is none, never 50", () => {
  assert.equal(initialSetupForm(LIVE).settlement, "self-hosted");
  assert.equal(initialSetupForm(LIVE).tokensPerUsd, "50");
  assert.equal(settlementPreset("hosted", LIVE).tokensPerUsd, "585");
  assert.equal(initialSetupForm(null).tokensPerUsd, "");
  assert.equal(settlementPreset("hosted", null).tokensPerUsd, "");
});

test("formatUtcDate gives the day in UTC", () => {
  assert.equal(formatUtcDate("2026-12-11T00:59:13.181Z"), "11 Dec 2026");
  assert.equal(formatUtcDate("2026-12-31T23:59:59Z"), "31 Dec 2026");
  assert.equal(formatUtcDate("2027-01-01T00:00:00+02:00"), "31 Dec 2026");
  assert.equal(formatUtcDate("not a date"), null);
});

test("readTokensPerUsd accepts positive plain decimals only", () => {
  assert.equal(readTokensPerUsd("585"), 585);
  assert.equal(readTokensPerUsd(" 0.5 "), 0.5);
  for (const bad of ["", "0", "0.0", "-1", "1e3", "abc", "0.0000001", "Infinity"]) {
    assert.equal(readTokensPerUsd(bad), null, bad);
  }
});

test("a config written from either setup parses with the gateway schema, at the live rate", () => {
  for (const settlement of ["self-hosted", "hosted"] as const) {
    const form = { ...initialSetupForm(LIVE), ...settlementPreset(settlement, LIVE), payTo: PAY_TO };
    const hash = form.assetPackageHash.replace(/^hash-/, "");
    const parsed = cascetConfigSchema.safeParse(sellerConfig(form, { payTo: PAY_TO, assetHash: hash }));
    assert.ok(parsed.success, `${settlement}: ${JSON.stringify(parsed.error?.issues)}`);
    assert.equal(parsed.data.asset.symbol, SETUP_TOKENS[settlement].symbol);
    assert.equal(parsed.data.facilitator.url, FACILITATOR_URLS[settlement]);
    const price = usdPriceToTokenUnits("$0.01", parsed.data.asset);
    // The public test gateway's own prices: $0.01 = 0.5 CX402 = 5.85 test WCSPR.
    assert.equal(price, settlement === "hosted" ? 5_850_000_000n : 500_000_000n);
  }
});

test("the hosted setup names a testnet node for the gateway's on-chain checks; the self-hosted one does not", () => {
  const configOf = (settlement: "self-hosted" | "hosted") => {
    const form = { ...initialSetupForm(LIVE), ...settlementPreset(settlement, LIVE), payTo: PAY_TO };
    return sellerConfig(form, { payTo: PAY_TO, assetHash: form.assetPackageHash.replace(/^hash-/, "") });
  };
  const hosted = cascetConfigSchema.safeParse(configOf("hosted"));
  assert.ok(hosted.success);
  assert.equal(hosted.data.settlement.nodeUrl, TESTNET_NODE_URL);
  assert.equal(TESTNET_NODE_URL, "https://node.testnet.casper.network/rpc");
  assert.equal("settlement" in configOf("self-hosted"), false);
});

test("a blank or invalid rate is written as null, so the schema refuses the config instead of using 50", () => {
  for (const tokensPerUsd of ["", "abc"]) {
    const form = { ...initialSetupForm(LIVE), tokensPerUsd, payTo: PAY_TO };
    const config = sellerConfig(form, { payTo: PAY_TO, assetHash: CX402_HASH }) as { asset: { tokensPerUsd: unknown } };
    assert.equal(config.asset.tokensPerUsd, null);
    const parsed = cascetConfigSchema.safeParse(config);
    assert.ok(!parsed.success);
    assert.ok(parsed.error.issues.some((issue) => issue.path.join(".") === "asset.tokensPerUsd"));
  }
});

test("the config names the public URL when it is a valid https origin", () => {
  const base = { ...initialSetupForm(LIVE), payTo: PAY_TO };
  const resolved = { payTo: PAY_TO, assetHash: CX402_HASH };
  const withUrl = sellerConfig({ ...base, publicUrl: "https://MCP.example.com/" }, resolved);
  assert.equal(withUrl.publicUrl, "https://mcp.example.com");
  const parsed = cascetConfigSchema.safeParse(withUrl);
  assert.ok(parsed.success);
  assert.equal(parsed.data.publicUrl, "https://mcp.example.com");
  assert.equal("publicUrl" in sellerConfig(base, resolved), false);
  assert.equal("publicUrl" in sellerConfig({ ...base, publicUrl: "http://mcp.example.com" }, resolved), false);
});

test("readPublicUrl wants the https origin buyers reach, with no path", () => {
  assert.deepEqual(readPublicUrl(" https://mcp.example.com "), { ok: true, origin: "https://mcp.example.com" });
  assert.deepEqual(readPublicUrl("https://mcp.example.com:8443/"), { ok: true, origin: "https://mcp.example.com:8443" });
  assert.equal(readPublicUrl("").ok, false);
  assert.equal((readPublicUrl("") as { empty: boolean }).empty, true);
  for (const bad of ["http://mcp.example.com", "http://localhost:4402", "https://mcp.example.com/mcp", "mcp.example.com", "*"]) {
    const result = readPublicUrl(bad);
    assert.equal(result.ok, false, bad);
    assert.equal((result as { empty: boolean }).empty, false, bad);
  }
});

test("the buyer link points /connect at the public URL, never at localhost, and /connect reads it back", () => {
  const href = buyerSetupHref({
    publicUrl: "https://mcp.example.com",
    payTo: PAY_TO,
    assetHash: TEST_WCSPR,
    perCallRaw: 11_700_000_000n,
    decimals: 9,
  });
  assert.ok(href);
  assert.ok(href.startsWith("/connect?"));
  assert.ok(!href.includes("localhost"));
  const prefill = readConnectPrefill(new URLSearchParams(href.slice("/connect?".length)));
  assert.equal(prefill.gatewayUrl, "https://mcp.example.com/mcp");
  assert.deepEqual(prefill.sellers, [PAY_TO]);
  assert.deepEqual(prefill.assets, [TEST_WCSPR]);
  assert.equal(prefill.perCall, "11.7");
  // cascet connect does not start without a session limit: ten calls at the highest price.
  assert.equal(BUYER_SESSION_CALLS, 10n);
  assert.equal(prefill.session, "117");
  assert.equal(prefill.decimals, "9");
  assert.equal(prefill.requestedMainnet, false);
});

test("/connect opens the buyer link on its Another gateway tab, on testnet, under the link warning", () => {
  const href = buyerSetupHref({
    publicUrl: "https://mcp.example.com",
    payTo: PAY_TO,
    assetHash: TEST_WCSPR,
    perCallRaw: 11_700_000_000n,
    decimals: 9,
  });
  assert.ok(href);
  const start = readConnectStart(new URLSearchParams(href.slice("/connect?".length)));
  assert.equal(start.tab, "other");
  assert.deepEqual(start.prefill.applied, ["gateway URL", "seller", "token", "token decimals", "per-call cap", "session cap"]);
  assert.equal(start.other.network, "testnet");
  assert.equal(start.other.gatewayUrl, "https://mcp.example.com/mcp");
  assert.equal(start.other.sellers, PAY_TO);
  assert.equal(start.other.assets, TEST_WCSPR);
  assert.equal(start.other.decimals, "9");
  assert.equal(start.other.perCall, "11.7");
  assert.equal(start.other.session, "117", "every limit cascet connect needs is filled in, for the buyer to check");
});

test("there is no buyer link without a public https URL", () => {
  const link = (publicUrl: string) => buyerSetupHref({ publicUrl, payTo: PAY_TO, assetHash: CX402_HASH, perCallRaw: null, decimals: 9 });
  assert.equal(link(""), null);
  assert.equal(link("http://localhost:4402"), null);
  assert.equal(link("https://mcp.example.com/mcp"), null);
  assert.equal(link("https://mcp.example.com"), "/connect?gateway=https%3A%2F%2Fmcp.example.com%2Fmcp&seller=" + PAY_TO + "&asset=" + CX402_HASH);
});
