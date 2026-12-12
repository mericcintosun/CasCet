import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_LIMITS, presetLimitValues, readConnectPrefill, readConnectStart } from "./start";
import { connectNetworkOf } from "./config";
import {
  CONNECT_PRESETS,
  OFFICIAL_WCSPR,
  PUBLIC_TEST_GATEWAY,
  PUBLIC_TEST_PRESET_ID,
  type ConnectPreset,
} from "../gateways/registry";

const SELLER = `00${"ab".repeat(32)}`;
const ASSET = "cd".repeat(32);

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

// ── /connect rebuild: the reviewed preset, the Claude Code line, the hints and the key command ──

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
const WCSPR_TESTNET = OFFICIAL_WCSPR["casper:casper-test"];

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
