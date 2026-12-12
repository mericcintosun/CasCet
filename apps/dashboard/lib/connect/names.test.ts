import { test } from "node:test";
import assert from "node:assert/strict";
import { knownToken, listedSellerName } from "./names";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY, TOKEN_LABELS } from "../gateways/registry";

const SELLER = `00${"ab".repeat(32)}`;
const ASSET = "cd".repeat(32);
const WCSPR_TESTNET = OFFICIAL_WCSPR["casper:casper-test"];
const CX402 = PUBLIC_TEST_GATEWAY.assets.find((a) => a.issuer === "cascet-test")!.hash;

test("tokens and sellers are named from the registry: official Wrapped CSPR, CX402 as CasCet's test token", () => {
  assert.deepEqual(knownToken(WCSPR_TESTNET), {
    hash: WCSPR_TESTNET,
    label: TOKEN_LABELS.wcsprTestnet,
    symbol: "WCSPR",
    network: "casper:casper-test",
    issuer: "official",
  });
  assert.deepEqual(knownToken(`hash-${OFFICIAL_WCSPR["casper:casper"].toUpperCase()}`), {
    hash: OFFICIAL_WCSPR["casper:casper"],
    label: TOKEN_LABELS.wcsprMainnet,
    symbol: "WCSPR",
    network: "casper:casper",
    issuer: "official",
  });
  assert.deepEqual(knownToken(CX402), {
    hash: CX402,
    label: "CX402 (CasCet test token)",
    symbol: "CX402",
    network: "casper:casper-test",
    issuer: "cascet-test",
  });
  assert.equal(knownToken(ASSET), null);
  assert.equal(listedSellerName(PUBLIC_TEST_GATEWAY.payTo), "CasCet public test gateway");
  assert.equal(listedSellerName(PUBLIC_TEST_GATEWAY.payTo.toUpperCase()), "CasCet public test gateway");
  assert.equal(listedSellerName(SELLER), null);
});
