import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KNOWN_CEP3009_ASSETS } from "@cascet/core";
import * as registry from "./registry";
import {
  CONNECT_PRESETS,
  GATEWAYS,
  NETWORK_LABELS,
  OFFICIAL_WCSPR,
  PUBLIC_TEST_GATEWAY,
  PUBLIC_TEST_PRESET_ID,
  TOKEN_LABELS,
  connectPresetHref,
  gatewaysOn,
  getConnectPreset,
  getGateway,
  type CasperNetwork,
} from "./registry";
import { BANNED_PHRASES, SET_LIMITS_HREF } from "../site/constants";

const HEX64 = /^[0-9a-f]{64}$/;
const PAYTO = /^00[0-9a-f]{64}$/;

/** Today's live discovery document of the public test gateway (2026-12-11). */
const LIVE = JSON.parse(readFileSync(new URL("../fixtures/public-test-gateway.x402.json", import.meta.url), "utf8")) as {
  items: Array<{
    resource: string;
    accepts: Array<{ network: string; amount: string; asset: string; payTo: string; extra: { symbol: string; decimals: string } }>;
  }>;
};

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test("every gateway entry is complete and well formed", () => {
  assert.ok(GATEWAYS.length >= 1);
  assert.equal(new Set(GATEWAYS.map((g) => g.id)).size, GATEWAYS.length, "ids are unique");
  for (const g of GATEWAYS) {
    assert.match(g.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, "the id is a plain anchor");
    assert.ok(g.name.trim() && g.operator.trim());
    assert.ok(Object.hasOwn(NETWORK_LABELS, g.network), g.network);
    const mcp = new URL(g.mcpUrl);
    const discovery = new URL(g.discoveryUrl);
    assert.equal(mcp.protocol, "https:");
    assert.equal(discovery.origin, mcp.origin, "one gateway, one origin");
    assert.equal(discovery.pathname, "/.well-known/x402.json");
    // The URLs go into copyable shell commands (lib/tools/page.ts): no query or fragment.
    for (const url of [mcp, discovery]) assert.equal(url.search + url.hash, "", url.href);
    assert.match(g.payTo, PAYTO, "payTo is 00 + a 64-hex account hash");
    assert.ok(g.assets.length >= 1 && g.tools.length >= 1);
    assert.equal(new Set(g.assets.map((a) => a.hash)).size, g.assets.length, "assets are unique");
    for (const a of g.assets) {
      assert.match(a.hash, HEX64, `${a.symbol} hash is bare 64 hex`);
      assert.match(a.symbol, /^[A-Za-z0-9]{1,12}$/);
      assert.ok(Number.isInteger(a.decimals) && a.decimals >= 0 && a.decimals <= 18);
      assert.ok(a.label.trim());
    }
    assert.equal(new Set(g.tools.map((t) => t.id)).size, g.tools.length, "tools are unique");
    for (const t of g.tools) {
      assert.match(t.id, /^[A-Za-z0-9_.-]{1,128}$/);
      assert.ok(t.description.trim() && !t.description.includes("\n") && t.description.length <= 120, t.id);
    }
    assert.ok(g.feePayer.facilitator.trim());
    if (g.feePayer.kind === "account") {
      assert.match(g.feePayer.publicKey, /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/, "the fee payer is a Casper public key");
    } else {
      assert.equal(new URL(g.feePayer.url).protocol, "https:");
    }
  }
  assert.equal(getGateway("public-test-gateway"), PUBLIC_TEST_GATEWAY);
  assert.equal(getGateway("nope"), undefined);
  assert.deepEqual(gatewaysOn("casper:casper-test"), [PUBLIC_TEST_GATEWAY]);
  assert.deepEqual(gatewaysOn("casper:casper"), []);
});

test("OFFICIAL_WCSPR is the official Wrapped CSPR of @cascet/core on both networks", () => {
  for (const network of Object.keys(NETWORK_LABELS) as CasperNetwork[]) {
    assert.match(OFFICIAL_WCSPR[network], HEX64);
    assert.deepEqual(KNOWN_CEP3009_ASSETS[network], [OFFICIAL_WCSPR[network]]);
  }
});

test("only the official token is called WCSPR or Wrapped CSPR, and CasCet's token is CX402", () => {
  for (const g of GATEWAYS) {
    for (const a of g.assets) {
      const looksLikeWcspr = a.symbol.toUpperCase() === "WCSPR" || /wrapped cspr/i.test(a.label);
      if (a.issuer === "official") {
        assert.equal(a.hash, OFFICIAL_WCSPR[g.network]);
        assert.equal(a.symbol, "WCSPR");
        assert.equal(a.label, g.network === "casper:casper-test" ? TOKEN_LABELS.wcsprTestnet : TOKEN_LABELS.wcsprMainnet);
      } else {
        assert.ok(!looksLikeWcspr, `${a.hash} is not official, so it is not WCSPR`);
        assert.equal(a.label, TOKEN_LABELS.cx402);
        assert.equal(a.symbol, "CX402");
      }
    }
  }
});

test("no value in the registry suggests CasCet's mainnet token or uses a banned phrase", () => {
  const texts = strings(registry);
  assert.ok(texts.length > 20, "the scan found the registry");
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) {
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    }
  }
});

test("the public test gateway matches its live discovery document of 2026-12-11", () => {
  const g = PUBLIC_TEST_GATEWAY;
  const origin = new URL(g.discoveryUrl).origin;
  const listed = LIVE.items.map((item) => decodeURIComponent(new URL(item.resource).pathname.replace(/^\/tools\//, "")));
  assert.deepEqual(listed, g.tools.map((t) => t.id), "the same tools, in the same order");
  for (const item of LIVE.items) {
    assert.equal(new URL(item.resource).origin, origin);
    assert.deepEqual(
      item.accepts.map((a) => a.asset),
      g.assets.map((a) => a.hash),
      "the same tokens, in the same order",
    );
    for (const accept of item.accepts) {
      const asset = g.assets.find((a) => a.hash === accept.asset)!;
      assert.equal(accept.network, g.network);
      assert.equal(accept.payTo, g.payTo);
      assert.equal(accept.extra.symbol, asset.symbol);
      assert.equal(Number(accept.extra.decimals), asset.decimals);
    }
  }
});

test("get_defi_yields is described by what it returns: native and liquid staking, no pool estimates", () => {
  const source = readFileSync(new URL("../../../../servers/casper-defi-data/src/server.ts", import.meta.url), "utf8");
  const venues = new Set([...source.matchAll(/venue: "([^"]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...venues], ["Native staking (validator delegation)", "Liquid staking (stCSPR, ~10% commission)"]);
  const description = PUBLIC_TEST_GATEWAY.tools.find((t) => t.id === "get_defi_yields")?.description ?? "";
  assert.equal(description, "Yields on Casper: native staking and liquid staking (stCSPR)");
  assert.doesNotMatch(description, /pool|\bLP\b|\bDEX\b|exchange/i);
});

test("the public test gateway's fee payer is the account that settled its payments on chain", () => {
  // The initiator of tx 2c41d4b8… (2026-11-20) and 11ac5e9d… (2026-11-23), both Wrapped CSPR settles to
  // its payTo: CasCet's self-hosted facilitator. The hosted CSPR.cloud facilitator never settled for it.
  assert.deepEqual(PUBLIC_TEST_GATEWAY.feePayer, {
    kind: "account",
    facilitator: "CasCet's self-hosted facilitator",
    publicKey: "0126065e53ea62cb513c3d8712d0ced9a65424bbc5b277569f86dc76e3b34ab08c",
  });
});

test("the public-test preset is consistent with its gateway", () => {
  const preset = getConnectPreset(PUBLIC_TEST_PRESET_ID);
  assert.ok(preset);
  assert.equal(preset, CONNECT_PRESETS["public-test"]);
  const g = getGateway(preset.gatewayId);
  assert.ok(g);
  assert.equal(preset.gatewayUrl, g.mcpUrl);
  assert.equal(preset.network, g.network);
  assert.equal(preset.network, "casper:casper-test", "a preset never selects mainnet");
  assert.deepEqual([...preset.allowedPayTo], [g.payTo]);
  for (const payTo of preset.allowedPayTo) assert.match(payTo, PAYTO);
  // One token, the official Wrapped CSPR: the session cap then bounds the total.
  assert.deepEqual([...preset.allowedAssets], [OFFICIAL_WCSPR[g.network]]);
  const asset = g.assets.find((a) => a.hash === preset.allowedAssets[0]);
  assert.ok(asset);
  assert.equal(preset.decimals, asset.decimals);
  const unit = 10n ** BigInt(preset.decimals);
  assert.equal(BigInt(preset.maxPerCallRaw), 1n * unit, "1 WCSPR per call");
  assert.equal(BigInt(preset.maxSessionRaw), 60n * unit, "60 WCSPR per session");
  assert.ok(BigInt(preset.maxPerCallRaw) <= BigInt(preset.maxSessionRaw));
});

test("the per-call cap is below every live price, so the first call is refused", () => {
  const preset = getConnectPreset(PUBLIC_TEST_PRESET_ID)!;
  const prices = LIVE.items.flatMap((item) => item.accepts.filter((a) => preset.allowedAssets.includes(a.asset)).map((a) => BigInt(a.amount)));
  assert.equal(prices.length, LIVE.items.length, "every tool has a price in the allowed token");
  for (const price of prices) assert.ok(price > BigInt(preset.maxPerCallRaw));
});

test("getConnectPreset accepts only known ids", () => {
  for (const id of [null, undefined, "", "Public-Test", "public-test ", "constructor", "__proto__", "toString"]) {
    assert.equal(getConnectPreset(id), null, String(id));
  }
});

test("every Set your agent's limits link opens the public-test preset", () => {
  assert.equal(connectPresetHref(PUBLIC_TEST_PRESET_ID), "/connect?preset=public-test");
  assert.equal(SET_LIMITS_HREF, connectPresetHref(PUBLIC_TEST_PRESET_ID));
});
