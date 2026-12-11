/**
 * The fee payer of the live checks (lib/status/check.ts): which accounts pay the network fee of a settle (a
 * facilitator's GET /supported), what an account holds (a node's query_balance answer) and what that means for
 * the report. Pure.
 */
import { NETWORK_LABELS, type CasperNetwork } from "../gateways/registry";
import { isRecord, MAX_ITEMS_READ, parseBody, type Probe } from "./readings";
import { STATUS_NETWORK } from "./target";

/** A fee payer holding at least this much passes: 10 CSPR, in motes. */
export const FEE_PAYER_UP_MOTES = 10_000_000_000n;
/** Below this the fee-payer check fails: 3 CSPR, in motes. In between it is "degraded". */
export const FEE_PAYER_DOWN_MOTES = 3_000_000_000n;

/**
 * Motes → whole CSPR, rounded down to 2 decimals, with thousands separators:
 * 9976860000000n → "9,976.86", 2145235542n → "2.14", 10000000000n → "10".
 * Rounded down so a balance just under a threshold never reads as the threshold.
 */
export function formatCspr(motes: bigint): string {
  const cents = (motes < 0n ? 0n : motes) / 10_000_000n;
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (cents % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

const ACCOUNT_HASH = /^[0-9a-f]{64}$/;
/** A CSPR balance in motes: an integer string (the total supply has 20 digits). */
const MOTES = /^\d{1,30}$/;
/** Fee payer accounts whose balance is read at most: a facilitator names one or two per network. */
const MAX_FEE_PAYERS = 4;

export interface FeePayerList {
  /** Account hashes (bare, lowercase hex), in the facilitator's order, at most 4. */
  accounts: string[];
  /**
   * True when every account pays fees on the network (kinds[].extra.feePayer,
   * signers[network]): then the lowest balance decides. False for a list across
   * all Casper networks (signers["casper:*"]): then the account that holds the
   * most CSPR on the network is taken as its fee payer.
   */
  networkSpecific: boolean;
}

function accountHashOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().toLowerCase().replace(/^account-hash-/, "");
  return ACCOUNT_HASH.test(hex) ? hex : null;
}

/**
 * The accounts that may pay the network fee of a settle on `network`, from a
 * facilitator's GET /supported answer, most specific source first:
 * kinds[].extra.feePayer of the "exact" kind for `network` (the hosted
 * facilitator's earlier format), then signers[network], then
 * signers["casper:*"] (its format in December 2026, one list for mainnet and
 * testnet). Only strictly formatted account hashes are kept.
 */
export function readFeePayerList(supported: unknown, network: CasperNetwork = STATUS_NETWORK): FeePayerList {
  if (!isRecord(supported)) return { accounts: [], networkSpecific: true };
  const kinds = Array.isArray(supported.kinds) ? supported.kinds.slice(0, MAX_ITEMS_READ) : [];
  for (const kind of kinds) {
    if (!isRecord(kind) || kind.scheme !== "exact" || kind.network !== network || !isRecord(kind.extra)) continue;
    const account = accountHashOf(kind.extra.feePayer);
    if (account !== null) return { accounts: [account], networkSpecific: true };
  }
  const signers = isRecord(supported.signers) ? supported.signers : {};
  const wildcard = `${network.split(":")[0]}:*`;
  for (const key of [network, wildcard]) {
    const list = Object.hasOwn(signers, key) ? signers[key] : undefined;
    if (!Array.isArray(list)) continue;
    const accounts: string[] = [];
    for (const entry of list.slice(0, MAX_ITEMS_READ)) {
      const account = accountHashOf(entry);
      if (account !== null && !accounts.includes(account)) accounts.push(account);
      if (accounts.length === MAX_FEE_PAYERS) break;
    }
    if (accounts.length > 0) return { accounts, networkSpecific: key === network };
  }
  return { accounts: [], networkSpecific: true };
}

export interface SupportedReading extends FeePayerList {
  /** Why the fee payer is not checked ("not checked: …"), or null when there are accounts to read. */
  detail: string | null;
}

/** Read the facilitator's GET /supported: the fee payer accounts to check, or why there are none. */
export function readSupported(probe: Probe, network: CasperNetwork = STATUS_NETWORK): SupportedReading {
  const none = (why: string): SupportedReading => ({ accounts: [], networkSpecific: true, detail: `not checked: ${why}` });
  if (!probe.ok) {
    if (probe.reason === "timeout") return none("the facilitator did not answer in time");
    if (probe.reason === "too-large") return none("the facilitator's answer was too large to read");
    return none("could not connect to the facilitator");
  }
  if (probe.status !== 200) return none(`the facilitator answered HTTP ${probe.status}`);
  const doc = parseBody(probe.body);
  if (!isRecord(doc)) return none("the facilitator's answer was not valid JSON");
  const list = readFeePayerList(doc, network);
  if (list.accounts.length === 0) return none(`the facilitator names no fee payer for ${NETWORK_LABELS[network]}`);
  return { ...list, detail: null };
}

/** The balance in motes of a query_balance answer; null for an error (no such purse), a failed request or anything malformed. */
export function readBalance(probe: Probe): bigint | null {
  if (!probe.ok || probe.status !== 200) return null;
  const reply = parseBody(probe.body);
  const result = isRecord(reply) && isRecord(reply.result) ? reply.result : undefined;
  return typeof result?.balance === "string" && MOTES.test(result.balance) ? BigInt(result.balance) : null;
}

export interface FeePayerBalance {
  /** The account as the check knows it: a bare account hash or a public key, hex. */
  account: string;
  motes: bigint;
}

export type FeePayerVerdict = { state: "up" | "degraded" | "down" | "skipped"; detail: string };

/**
 * Judge the fee payer from the balances that could be read: at least
 * {@link FEE_PAYER_UP_MOTES} passes, under {@link FEE_PAYER_DOWN_MOTES} fails,
 * and in between it is "degraded". See {@link FeePayerList.networkSpecific} for
 * which balance counts when there are several.
 */
export function judgeFeePayer(balances: readonly FeePayerBalance[], networkSpecific: boolean): FeePayerVerdict {
  if (balances.length === 0) return { state: "skipped", detail: "not checked: the fee payer's balance could not be read" };
  const pick = balances.reduce((a, b) => ((networkSpecific ? b.motes < a.motes : b.motes > a.motes) ? b : a));
  const lowest = networkSpecific && balances.length > 1 ? `, the lowest of ${balances.length}` : "";
  const holds = `fee payer ${pick.account.slice(0, 8)}… holds ${formatCspr(pick.motes)} CSPR${lowest}`;
  if (pick.motes >= FEE_PAYER_UP_MOTES) return { state: "up", detail: holds };
  if (pick.motes >= FEE_PAYER_DOWN_MOTES) return { state: "degraded", detail: `${holds}, which is running low` };
  return { state: "down", detail: `${holds}, too little to keep settling payments` };
}
