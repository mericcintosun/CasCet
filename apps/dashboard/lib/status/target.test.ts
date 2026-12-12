import { test } from "node:test";
import assert from "node:assert/strict";
import { NODE_URL } from "../casper/constants";
import { PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { STATUS_FEE_PAYER, STATUS_GATEWAY_URL, STATUS_NETWORK, STATUS_NODE_URL } from "./target";
import { SELF_HOSTED_FEE_PAYER } from "./test-fixtures";

test("the checks target the registry's public test gateway, its own fee payer and the site's testnet node", () => {
  assert.equal(STATUS_GATEWAY_URL, "https://cascet.mericcintosun.com");
  assert.equal(STATUS_GATEWAY_URL, new URL(PUBLIC_TEST_GATEWAY.discoveryUrl).origin);
  assert.equal(STATUS_NETWORK, "casper:casper-test");
  // The account that settles this gateway's payments, not the hosted facilitator's.
  assert.equal(STATUS_FEE_PAYER, PUBLIC_TEST_GATEWAY.feePayer);
  assert.deepEqual(STATUS_FEE_PAYER, {
    kind: "account",
    facilitator: "CasCet's self-hosted facilitator",
    publicKey: SELF_HOSTED_FEE_PAYER,
  });
  assert.equal(STATUS_NODE_URL, NODE_URL);
});
