/**
 * Recorded answers of the hosted CSPR.cloud facilitator's GET /supported
 * (https://x402-facilitator.cspr.cloud/supported, no authentication): the
 * same JSON, key order included, with the signer hashes named.
 *
 * x402 v2 lists signers per CAIP family ("casper:*"), so the answer does not
 * say which signer pays on which network. A read-only `query_balance` on
 * 2026-12-11 told them apart: only 81d557c9… has a testnet main purse
 * (675.858 CSPR) and only d8af1dc2… has a mainnet one (9,976.862 CSPR).
 *
 * The order of the kinds and of the signers changes from one answer to the
 * next (eight reads on 2026-12-11 gave three different orders), so nothing
 * may depend on it.
 */

/** The testnet fee payer: the only listed signer with a testnet main purse (read-only `query_balance`, 2026-12-11). */
export const HOSTED_TESTNET_SIGNER = "81d557c9dcaadea97c34d79bf7b6af07aa9d760e5dd1aabf78a45fb39e072c3a";
/** The mainnet fee payer: the only listed signer with a mainnet main purse (read-only `query_balance`, 2026-12-11). */
export const HOSTED_MAINNET_SIGNER = "d8af1dc245e14a56157c171c614eb099d8aa7ea69f485fe6d48719123c90b033";

/** Recorded 2026-11-01: each kind still named its network's fee payer in `extra.feePayer`. */
export const HOSTED_SUPPORTED_2026_11_01 = {
  kinds: [
    { x402Version: 2, scheme: "exact", network: "casper:casper", extra: { feePayer: HOSTED_MAINNET_SIGNER } },
    { x402Version: 2, scheme: "exact", network: "casper:casper-test", extra: { feePayer: HOSTED_TESTNET_SIGNER } },
  ],
  extensions: [],
  signers: { "casper:*": [HOSTED_MAINNET_SIGNER, HOSTED_TESTNET_SIGNER] },
};

/** Recorded 2026-12-11: the kinds carry no `extra`; the signers are listed only under "casper:*". */
export const HOSTED_SUPPORTED_2026_12_11 = {
  kinds: [
    { x402Version: 2, scheme: "exact", network: "casper:casper-test" },
    { x402Version: 2, scheme: "exact", network: "casper:casper" },
  ],
  extensions: [],
  signers: { "casper:*": [HOSTED_MAINNET_SIGNER, HOSTED_TESTNET_SIGNER] },
};
