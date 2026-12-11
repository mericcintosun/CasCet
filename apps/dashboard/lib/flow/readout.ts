/**
 * What the flow diagram writes next to its numbers, in the page language: token amounts and the value column of
 * the bridge's limits readout. Client-safe (no imports but types).
 */
import type { Lang } from "../i18n/config";
import type { FlowExample } from "./example";
import type { FlowLimit, FlowScenario, RingState } from "./timeline";

/** A token amount in the page language (5.85 → "5,85" in Turkish). For display only. */
export function formatAmount(value: number, lang: Lang): string {
  return new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value);
}

export interface ReadoutContext {
  example: FlowExample;
  scenario: FlowScenario;
  lang: Lang;
  /** The payee row's value once it has passed: the seller is on the visitor's list ("on your list"). */
  listed: string;
}

/**
 * The value column of the limits readout. Until its ring checks, a budget row shows its limit ("≤ 12"); once it
 * has checked, it shows the comparison the bridge made ("5.85 ≤ 12", "5.85 > 1"). The token row names the token;
 * the payee row is empty until it passes, then says the seller is on the list. This session has spent nothing
 * yet, so the session check compares the price alone.
 */
export function readoutValue(limit: FlowLimit, state: RingState, { example, scenario, lang, listed }: ReadoutContext): string | null {
  if (limit === "payTo") return state === "pass" ? listed : null;
  if (limit === "asset") return example.token;
  const budget = example.limits[scenario][limit];
  const amount = (n: number) => formatAmount(n, lang);
  if (state !== "pass" && state !== "fail") return `≤ ${amount(budget)}`;
  return `${amount(example.price)} ${example.price <= budget ? "≤" : ">"} ${amount(budget)}`;
}
