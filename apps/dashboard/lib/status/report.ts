/**
 * The report of the live checks (lib/status/check.ts), as /api/status answers it, and how its checks add up to one
 * overall state. Pure, with no server code: lib/tools reads its types and check ids for the page.
 */

export const CHECK_IDS = ["discovery", "mcp", "paywall", "upstream", "feePayer"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/**
 * "up" passes and "down" fails. "degraded" (the fee payer only) passes for now
 * but is running low. "skipped": the check could not run, because an earlier
 * one gave it nothing to test (paywall) or because the fee payer or its
 * balance could not be read (feePayer; this one does not change `overall`).
 */
export type CheckState = "up" | "degraded" | "down" | "skipped";

export interface CheckResult {
  id: CheckId;
  state: CheckState;
  /** Round-trip time in ms, body included; null when no answer arrived or the check did not run. */
  latencyMs: number | null;
  /** One short sentence about what was seen. Never response text. */
  detail: string;
}

export type OverallState = "operational" | "degraded" | "down";

export interface StatusFacts {
  gatewayVersion: string | null;
  x402Version: number | null;
  paidTools: number | null;
  /** Symbols of the tokens the paid tools accept, e.g. ["WCSPR", "CX402"]. */
  tokens: string[];
  /** CAIP-2 networks the paid tools accept payment on. */
  networks: string[];
  /** Path of the paid tool the paywall check called, e.g. "/tools/get_cspr_market_data". */
  paidToolPath: string | null;
}

export interface StatusReport {
  gateway: string;
  /** ISO time the checks finished. */
  checkedAt: string;
  overall: OverallState;
  checks: CheckResult[];
  facts: StatusFacts;
}

/** All checks pass: operational. No check got a valid answer: down. Anything else: degraded. */
export function summarize(checks: readonly Pick<CheckResult, "state">[]): OverallState {
  if (checks.length > 0 && checks.every((c) => c.state === "up")) return "operational";
  if (checks.every((c) => c.state !== "up" && c.state !== "degraded")) return "down";
  return "degraded";
}

/**
 * The overall state of a report. The gateway's own four checks decide it, as
 * {@link summarize} does; the fee payer can only lower "operational" to
 * "degraded", because a gateway whose payments cannot settle is not fully
 * operational. A fee payer that could not be read ("skipped") changes nothing,
 * and a funded one never lifts a gateway that does not answer. So "operational",
 * "degraded" and "down" keep their meaning for the README badge, which reads it.
 */
export function overallOf(checks: readonly Pick<CheckResult, "id" | "state">[]): OverallState {
  const overall = summarize(checks.filter((c) => c.id !== "feePayer"));
  const feePayer = checks.find((c) => c.id === "feePayer")?.state;
  return overall === "operational" && (feePayer === "down" || feePayer === "degraded") ? "degraded" : overall;
}
