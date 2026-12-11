import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AUTHORIZATION_STYLES, DEFAULT_SETTLE_PAYMENT_MOTES_BY_STYLE } from "./assets.js";
import {
  DEFAULT_FACILITATOR_URL,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  EXPECTED_SETTLE_FEE_MOTES_BY_STYLE,
  KNOWN_CEP3009_ASSETS,
  NETWORK_CASPER_MAINNET,
  NETWORK_CASPER_TESTNET,
  OFFICIAL_WCSPR_PACKAGES,
  isKnownCep3009Asset,
  isOfficialWcspr,
} from "./constants.js";

const WCSPR_MAINNET = "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6";
const WCSPR_TESTNET = "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";
// CasCet's own x402 tokens take `amount`, so the hosted facilitator cannot settle them.
const CASCET_X402_TESTNET = "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";
const CASCET_X402_MAINNET = "8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41";

describe("isKnownCep3009Asset", () => {
  it("knows the official Wrapped CSPR on each network, with or without hash-", () => {
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_MAINNET, WCSPR_MAINNET), true);
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_MAINNET, `hash-${WCSPR_MAINNET.toUpperCase()}`), true);
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_TESTNET, `hash-${WCSPR_TESTNET}`), true);
  });

  it("does not mix networks", () => {
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_TESTNET, WCSPR_MAINNET), false);
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_MAINNET, WCSPR_TESTNET), false);
    assert.equal(isKnownCep3009Asset("casper:unknown", WCSPR_MAINNET), false);
  });

  it("does not list CasCet's amount-style x402 tokens", () => {
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_TESTNET, `hash-${CASCET_X402_TESTNET}`), false);
    assert.equal(isKnownCep3009Asset(NETWORK_CASPER_MAINNET, `hash-${CASCET_X402_MAINNET}`), false);
  });

  it("answers false for a network that is a prototype key, instead of throwing", () => {
    for (const network of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      assert.equal(isKnownCep3009Asset(network, "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"), false);
    }
  });

  it("is frozen", () => {
    assert.ok(Object.isFrozen(KNOWN_CEP3009_ASSETS));
    assert.ok(Object.isFrozen(KNOWN_CEP3009_ASSETS[NETWORK_CASPER_MAINNET]));
  });
});

describe("facilitator defaults", () => {
  it("keeps the hosted URL and offers a loopback self-hosted URL", () => {
    assert.equal(DEFAULT_FACILITATOR_URL, "https://x402-facilitator.cspr.cloud");
    assert.equal(new URL(DEFAULT_SELF_HOSTED_FACILITATOR_URL).hostname, "127.0.0.1");
  });
});

describe("isOfficialWcspr", () => {
  it("knows the official Wrapped CSPR of each network, with or without hash-, in any case", () => {
    assert.equal(OFFICIAL_WCSPR_PACKAGES[NETWORK_CASPER_MAINNET], WCSPR_MAINNET);
    assert.equal(OFFICIAL_WCSPR_PACKAGES[NETWORK_CASPER_TESTNET], WCSPR_TESTNET);
    assert.equal(isOfficialWcspr(NETWORK_CASPER_MAINNET, WCSPR_MAINNET), true);
    assert.equal(isOfficialWcspr(NETWORK_CASPER_MAINNET, ` hash-${WCSPR_MAINNET.toUpperCase()} `), true);
    assert.equal(isOfficialWcspr(NETWORK_CASPER_TESTNET, `hash-${WCSPR_TESTNET}`), true);
  });

  it("does not mix networks, and is not CX402", () => {
    assert.equal(isOfficialWcspr(NETWORK_CASPER_TESTNET, WCSPR_MAINNET), false);
    assert.equal(isOfficialWcspr(NETWORK_CASPER_MAINNET, WCSPR_TESTNET), false);
    assert.equal(isOfficialWcspr(NETWORK_CASPER_TESTNET, CASCET_X402_TESTNET), false);
    for (const network of ["constructor", "__proto__", "toString", "casper:unknown"]) {
      assert.equal(isOfficialWcspr(network, WCSPR_MAINNET), false, network);
    }
  });

  it("is the token list the hosted facilitator is known to settle", () => {
    assert.ok(Object.isFrozen(OFFICIAL_WCSPR_PACKAGES));
    assert.deepEqual(KNOWN_CEP3009_ASSETS[NETWORK_CASPER_MAINNET], [WCSPR_MAINNET]);
    assert.deepEqual(KNOWN_CEP3009_ASSETS[NETWORK_CASPER_TESTNET], [WCSPR_TESTNET]);
  });
});

describe("EXPECTED_SETTLE_FEE_MOTES_BY_STYLE", () => {
  it("is the measured gas of one settle: about 1.46 CSPR for Wrapped CSPR, about 3.02 CSPR for CX402", () => {
    assert.deepEqual(EXPECTED_SETTLE_FEE_MOTES_BY_STYLE, { "legacy-amount": 3_020_000_000, "cep3009-value": 1_460_000_000 });
    assert.ok(Object.isFrozen(EXPECTED_SETTLE_FEE_MOTES_BY_STYLE));
  });

  it("stays between the consumption and the default limit of each style", () => {
    // Casper keeps a quarter of the unused limit on success, so a settle costs more than it consumes and less than its limit.
    const consumed = { "legacy-amount": 2_700_000_000, "cep3009-value": 1_118_000_000 };
    for (const style of AUTHORIZATION_STYLES) {
      const limit = DEFAULT_SETTLE_PAYMENT_MOTES_BY_STYLE[style];
      const expected = consumed[style] + (limit - consumed[style]) / 4;
      assert.ok(Math.abs(EXPECTED_SETTLE_FEE_MOTES_BY_STYLE[style] - expected) < 10_000_000, style);
      assert.ok(EXPECTED_SETTLE_FEE_MOTES_BY_STYLE[style] < limit, style);
    }
  });
});
