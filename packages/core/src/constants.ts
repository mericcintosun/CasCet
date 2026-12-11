import type { AuthorizationStyle } from "./assets.js";

/** CAIP-2 network identifiers for Casper. */
export const NETWORK_CASPER_MAINNET = "casper:casper";
export const NETWORK_CASPER_TESTNET = "casper:casper-test";

/** x402 protocol headers (as used by @x402 packages). */
export const HEADER_PAYMENT_SIGNATURE = "PAYMENT-SIGNATURE";
export const HEADER_PAYMENT_REQUIRED = "PAYMENT-REQUIRED";
export const HEADER_PAYMENT_RESPONSE = "PAYMENT-RESPONSE";

/**
 * CasCet cascade headers. A gateway returns the payment id of a settled call
 * in X-CASCET-PAYMENT-ID; when the paid tool itself buys from downstream paid
 * tools, the buyer client forwards that id as X-CASCET-PARENT-ID so the
 * downstream receipt links into the same payment chain.
 */
export const HEADER_CASCET_PAYMENT_ID = "x-cascet-payment-id";
export const HEADER_CASCET_PARENT_ID = "x-cascet-parent-id";

/**
 * Hosted x402 facilitator operated by MAKE Software on CSPR.cloud (mainnet and
 * testnet). The config schema applies it when `facilitator.url` is omitted.
 *
 * Limits, as of 2026-11:
 * - it needs a CSPR.cloud access token in `facilitator.apiKey`;
 * - it only settles CEP-3009 tokens whose `transfer_with_authorization` takes a
 *   `value` argument, such as the official Wrapped CSPR (see
 *   {@link KNOWN_CEP3009_ASSETS}).
 *
 * CasCet's own x402 token (testnet `hash-cb65a928…`, mainnet `hash-8dd4f1aa…`)
 * is the earlier reference build that takes `amount`, and
 * `@make-software/casper-x402` 1.0.0 still sends `amount`. Every hosted settle
 * against that token reverts with `User error: 64658` (Odra `MissingArg`), so a
 * gateway that sells it must use a self-hosted facilitator instead (see
 * {@link DEFAULT_SELF_HOSTED_FACILITATOR_URL}). The config schema refuses a
 * legacy-amount asset settled by this facilitator, and `cascet wrap` warns when
 * it is paired with any other asset that is not known to be CEP-3009.
 */
export const DEFAULT_FACILITATOR_URL = "https://x402-facilitator.cspr.cloud";

/**
 * Host of the hosted facilitator ({@link DEFAULT_FACILITATOR_URL}). It takes the
 * raw CSPR.cloud access key in the Authorization header (no "Bearer " prefix)
 * and only settles `cep3009-value` tokens.
 */
export const HOSTED_FACILITATOR_HOST = "x402-facilitator.cspr.cloud";

/** Whether `url` points at the hosted facilitator ({@link HOSTED_FACILITATOR_HOST}). False for anything unparsable. */
export function isHostedFacilitatorUrl(url: string): boolean {
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.$/, "") === HOSTED_FACILITATOR_HOST;
  } catch {
    return false;
  }
}

/**
 * Default address of CasCet's self-hosted facilitator
 * (`pnpm --filter @cascet/e2e facilitator` in a CasCet checkout). It builds its
 * own settlement in each token's style, `amount` for `legacy-amount` tokens such
 * as CasCet's own and `value` for CEP-3009 tokens such as Wrapped CSPR, and
 * pays the gas from its own fee-payer key.
 */
export const DEFAULT_SELF_HOSTED_FACILITATOR_URL = "http://127.0.0.1:4501";

/**
 * The official Wrapped CSPR (WCSPR) contract package on each network, bare
 * lower-case hex. One WCSPR is one CSPR: its payable `deposit` entry point
 * mints it 1:1, and it has CSPR's 9 decimals. Read on-chain (read-only RPC) on
 * 2026-12-11: name "Wrapped CSPR", symbol "WCSPR", 9 decimals on both networks.
 */
export const OFFICIAL_WCSPR_PACKAGES: Readonly<Record<string, string>> = Object.freeze({
  // Contract version 3.
  [NETWORK_CASPER_MAINNET]: "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
  // Contract version 8.
  [NETWORK_CASPER_TESTNET]: "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
});

/** True when `packageHash` (with or without `hash-`) is the official Wrapped CSPR on `network`. */
export function isOfficialWcspr(network: string, packageHash: string): boolean {
  const bare = packageHash.trim().toLowerCase().replace(/^hash-/, "");
  // Own keys only: a network such as "constructor" must not reach Object.prototype.
  return Object.hasOwn(OFFICIAL_WCSPR_PACKAGES, network) && OFFICIAL_WCSPR_PACKAGES[network] === bare;
}

/**
 * CEP-18 contract packages known to implement CEP-3009
 * `transfer_with_authorization(from, to, value, …)`, i.e. tokens the hosted
 * facilitator can settle. Keyed by CAIP-2 network; bare lower-case package hashes.
 * Checked on-chain (read-only RPC) on 2026-11-01.
 */
export const KNOWN_CEP3009_ASSETS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  // Official Wrapped CSPR (WCSPR).
  [NETWORK_CASPER_MAINNET]: Object.freeze([OFFICIAL_WCSPR_PACKAGES[NETWORK_CASPER_MAINNET]!]),
  [NETWORK_CASPER_TESTNET]: Object.freeze([OFFICIAL_WCSPR_PACKAGES[NETWORK_CASPER_TESTNET]!]),
});

/** True when `packageHash` (with or without `hash-`) is a known CEP-3009 `value` token on `network`. */
export function isKnownCep3009Asset(network: string, packageHash: string): boolean {
  const bare = packageHash.trim().toLowerCase().replace(/^hash-/, "");
  // Own keys only: a network such as "constructor" must not reach Object.prototype.
  return Object.hasOwn(KNOWN_CEP3009_ASSETS, network) && KNOWN_CEP3009_ASSETS[network]!.includes(bare);
}

/**
 * About what one settlement costs in gas, in motes, per authorization style.
 * On success Casper charges the gas consumed plus a quarter of the unused gas
 * limit (a reverted transaction costs the whole limit). These figures are the
 * measured consumption under the default settle limits of CasCet's
 * self-hosted facilitator (`DEFAULT_SETTLE_PAYMENT_MOTES_BY_STYLE`):
 *
 * - `cep3009-value` (Wrapped CSPR): 1.117 to 1.118 CSPR consumed on testnet
 *   (2026-11-02) under a 2.5 CSPR limit, so about 1.46 CSPR;
 * - `legacy-amount` (CX402, CasCet's test token): about 2.70 CSPR consumed
 *   under a 4 CSPR limit, so about 3.02 CSPR.
 *
 * The facilitator's fee payer pays it, not the buyer, and the seller still
 * receives the whole price: CSPR.cloud's fee payer for the hosted
 * facilitator, the operator's for a self-hosted one.
 */
export const EXPECTED_SETTLE_FEE_MOTES_BY_STYLE: Readonly<Record<AuthorizationStyle, number>> = Object.freeze({
  "legacy-amount": 3_020_000_000,
  "cep3009-value": 1_460_000_000,
});

/** Default gateway port. */
export const DEFAULT_GATEWAY_PORT = 4402;

/**
 * Environment variable holding the bearer token of `GET /receipts` when the
 * config sets `receipts.expose` to "token". Never put it in the config file.
 */
export const RECEIPTS_TOKEN_ENV = "CASCET_RECEIPTS_TOKEN";

/** Shortest receipts token the gateway accepts, in characters (`openssl rand -hex 32` gives 64). */
export const MIN_RECEIPTS_TOKEN_LENGTH = 32;
