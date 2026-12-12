/**
 * The sample world of the limits playground (components/pages/home/playground): three sellers, two tokens, six
 * calls an agent can make, and the limits the playground starts with. Everything is made up and nothing is read
 * from a network. Prices and limits are US cents: the page writes them as dollars ("$0.02"), the simulator reads
 * them as whole units.
 *
 * Honesty rule (design-v5.md): a simulation never shows anything that looks like a real account, token,
 * transaction hash or balance. The payees and token hashes below never reach the page, and they are visibly
 * synthetic, one byte repeated; scenario.test.ts checks that none of them is a key or hash of lib/gateways/registry.ts.
 */
import type { SimLimits } from "./policy-sim";

export type SimSellerId = "data" | "research" | "unknown";
export type SimTokenId = "wcspr" | "other";
export type SimToolId = "cspr" | "gold" | "yields" | "report";

/** The sample sellers. Synthetic payees: "00" + one byte repeated. */
export const SIM_SELLERS: Readonly<Record<SimSellerId, { payTo: string }>> = {
  data: { payTo: `00${"da".repeat(32)}` },
  research: { payTo: `00${"5e".repeat(32)}` },
  unknown: { payTo: `00${"ee".repeat(32)}` },
};
/** The order the playground lists the sellers in. */
export const SIM_SELLER_IDS: readonly SimSellerId[] = ["data", "research", "unknown"];

/** The sample tokens. Synthetic hashes: one byte repeated. */
export const SIM_TOKENS: Readonly<Record<SimTokenId, { hash: string }>> = {
  wcspr: { hash: "a1".repeat(32) },
  other: { hash: "c4".repeat(32) },
};
/** The order the playground lists the tokens in. */
export const SIM_TOKEN_IDS: readonly SimTokenId[] = ["wcspr", "other"];

/** One sample call: a tool, who sells it, the token it asks for and its price. */
export interface PlaygroundCall {
  /** Stable id of the sample call (React key). */
  id: string;
  toolId: SimToolId;
  sellerId: SimSellerId;
  tokenId: SimTokenId;
  /** The price in US cents, a whole number above zero. */
  cents: number;
}

/** The four limits as the visitor sets them, keyed as the dictionaries key them. Budgets in US cents. */
export interface PlaygroundControls {
  payTo: SimSellerId[];
  assets: SimTokenId[];
  perCall: number;
  perSession: number;
}

/**
 * The starting limits. With them every limit blocks one sample call: the unknown seller (who), the call in the
 * other token (which token), the 10-cent report (per call), and the fourth paid call of a session
 * (2 + 5 + 5 = 12 cents of 12).
 */
export const PLAYGROUND_DEFAULTS: Readonly<PlaygroundControls> = {
  payTo: ["data", "research"],
  assets: ["wcspr"],
  perCall: 5,
  perSession: 12,
};

/** The six calls, in the order the page lists them. */
export const PLAYGROUND_CALLS: readonly PlaygroundCall[] = [
  { id: "cspr", toolId: "cspr", sellerId: "data", tokenId: "wcspr", cents: 2 },
  { id: "gold", toolId: "gold", sellerId: "data", tokenId: "wcspr", cents: 5 },
  { id: "yields", toolId: "yields", sellerId: "data", tokenId: "wcspr", cents: 5 },
  { id: "gold-other", toolId: "gold", sellerId: "data", tokenId: "other", cents: 5 },
  { id: "report", toolId: "report", sellerId: "research", tokenId: "wcspr", cents: 10 },
  { id: "unknown", toolId: "cspr", sellerId: "unknown", tokenId: "wcspr", cents: 2 },
];

/** A budget or a price the simulator accepts: a whole number of cents above zero. */
export function isCents(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

/** The limits as the simulator reads them. An empty seller or token list blocks every call, as an empty allowlist would. */
export function simLimits(controls: PlaygroundControls): SimLimits {
  if (!isCents(controls.perCall) || !isCents(controls.perSession)) throw new Error("a budget must be a whole number of cents above zero");
  return {
    allowedPayTo: controls.payTo.map((id) => SIM_SELLERS[id].payTo),
    allowedAssets: controls.assets.map((id) => SIM_TOKENS[id].hash),
    maxPerCallRaw: String(controls.perCall),
    maxSessionRaw: String(controls.perSession),
  };
}
