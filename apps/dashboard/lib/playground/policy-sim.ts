/**
 * The four spending limits of the CasCet bridge, simulated in the browser for the home page's limits playground.
 *
 * Why a mirror: @cascet/client cannot run in a browser (its index imports node:fs, node:readline and
 * node:crypto) and has no browser entry. So this file repeats SpendPolicy.check/authorize of
 * packages/client/src/policy.ts for the checks a visitor can change (payee allowlist, token allowlist, per-call
 * budget, per-session budget), in the same order and with the same refusal text. policy-sim.test.ts runs the
 * real SpendPolicy on the same cases and requires the same decisions and the same messages, so a change in the
 * client fails a test here. Pure functions over plain data: React state can hold every value.
 */

/** A raw token amount: 1-40 decimal digits (the client's RAW_AMOUNT_PATTERN). */
const RAW = /^[0-9]{1,40}$/;

export type SimLimitId = "payTo" | "asset" | "perCall" | "session";

/** The visitor's limits. null = the limit is switched off (the bridge does not check it). */
export interface SimLimits {
  /** Payees the agent may pay: serialized keys, "00" + 64 hex. */
  allowedPayTo: readonly string[] | null;
  /** Tokens it may pay in: bare 64-hex package hashes. */
  allowedAssets: readonly string[] | null;
  /** Largest single payment, raw units. */
  maxPerCallRaw: string | null;
  /** Largest total per token for the session, raw units. */
  maxSessionRaw: string | null;
}

/** One payment a tool asks for (the fields of a 402 option the four limits read). */
export interface SimCall {
  payTo: string;
  asset: string;
  amountRaw: string;
}

/** Raw units already authorized this session, per token (bare hash → raw amount). */
export type SimSpent = Readonly<Record<string, string>>;

export type SimDecision =
  | { ok: true; amountRaw: string; spentAfterRaw: string }
  | { ok: false; limit: SimLimitId; reason: string };

/** What the bridge prints before the reason (packages/client/src/paying-fetch.ts). */
export const REFUSAL_PREFIX = "payment refused: ";

/** The bridge's whole refusal line: "payment refused: price 5850000000 exceeds the per-call budget 1000000000". */
export function refusalMessage(reason: string): string {
  return `${REFUSAL_PREFIX}${reason}`;
}

function raw(value: string, label: string): bigint {
  if (!RAW.test(value)) throw new Error(`${label} must be a whole number of raw token units; got ${JSON.stringify(value)}`);
  return BigInt(value);
}

function positive(value: string, label: string): bigint {
  const amount = raw(value, label);
  if (amount <= 0n) throw new Error(`${label} must be greater than zero; got ${JSON.stringify(value)}`);
  return amount;
}

const refuse = (limit: SimLimitId, reason: string): SimDecision => ({ ok: false, limit, reason });

/**
 * Check one payment against the limits without counting it (SpendPolicy.check). `spent` is what this session
 * already authorized; the session budget is per token, as in the client.
 */
export function checkCall(limits: SimLimits, call: SimCall, spent: SimSpent = {}): SimDecision {
  const payTo = call.payTo.toLowerCase();
  if (limits.allowedPayTo && !limits.allowedPayTo.some((p) => p.toLowerCase() === payTo)) {
    return refuse("payTo", `payTo ${payTo} is not allowlisted`);
  }
  const asset = call.asset.toLowerCase();
  if (limits.allowedAssets && !limits.allowedAssets.some((a) => a.toLowerCase() === asset)) {
    return refuse("asset", `asset ${asset} is not allowlisted`);
  }
  const amount = positive(call.amountRaw, "amount");
  if (limits.maxPerCallRaw !== null) {
    const maxPerCall = positive(limits.maxPerCallRaw, "maxPerCallRaw");
    if (amount > maxPerCall) return refuse("perCall", `price ${amount} exceeds the per-call budget ${maxPerCall}`);
  }
  const already = spent[asset] === undefined ? 0n : raw(spent[asset], "spent");
  if (limits.maxSessionRaw !== null) {
    const maxSession = positive(limits.maxSessionRaw, "maxSessionRaw");
    if (already + amount > maxSession) {
      return refuse(
        "session",
        `price ${amount} would exceed the session budget ${maxSession} for asset ${asset} (already authorized ${already})`,
      );
    }
  }
  return { ok: true, amountRaw: amount.toString(), spentAfterRaw: (already + amount).toString() };
}

/** Check one payment and, when it passes, count it against the session (SpendPolicy.authorize). */
export function authorizeCall(limits: SimLimits, call: SimCall, spent: SimSpent = {}): { decision: SimDecision; spent: SimSpent } {
  const decision = checkCall(limits, call, spent);
  if (!decision.ok) return { decision, spent };
  return { decision, spent: { ...spent, [call.asset.toLowerCase()]: decision.spentAfterRaw } };
}

/** Raw units authorized this session over every token. */
export function spentTotal(spent: SimSpent): bigint {
  return Object.values(spent).reduce((sum, value) => sum + raw(value, "spent"), 0n);
}
