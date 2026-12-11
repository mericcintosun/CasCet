import type { CheckState } from "./status";
import { readStatusSummary, type GatewayHealth } from "./status-summary";

/**
 * The /api/status report as the "Live checks" panel on /tools reads it in the
 * browser (app/tools/live-checks.tsx). Read defensively, like the live badge:
 * only known check ids and states, bounded numbers and short details are kept,
 * so the panel never shows something the report does not say. Imports only
 * types from lib/status.ts, which is server code.
 */

/** How often the open panel asks /api/status again while the tab is visible. */
export const LIVE_CHECKS_POLL_MS = 60_000;

export interface LiveCheck {
  id: string;
  state: CheckState;
  /** Round-trip time in ms; null when there was no answer or the check did not run. */
  latencyMs: number | null;
  detail: string;
}

export interface LiveReport {
  overall: GatewayHealth;
  /** ISO time the checks finished, or null when the report has no valid one. */
  checkedAt: string | null;
  checks: LiveCheck[];
}

const STATES: readonly string[] = ["up", "degraded", "down", "skipped"];
/** Checks read at most; a report has five. */
const MAX_CHECKS = 20;
/** Longest detail shown; the server writes one short sentence. */
const MAX_DETAIL_LENGTH = 300;
/** Longest believable response time: the server gives up on a request after seconds. */
const MAX_LATENCY_MS = 600_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The checks of an /api/status body whose id is one of `ids` (once each, in
 * the report's order), with its overall state and time; null when the body is
 * not a status report.
 */
export function readLiveReport(body: unknown, ids: readonly string[]): LiveReport | null {
  const summary = readStatusSummary(body);
  if (summary === null || !isRecord(body)) return null;
  const checks: LiveCheck[] = [];
  for (const check of Array.isArray(body.checks) ? body.checks.slice(0, MAX_CHECKS) : []) {
    if (!isRecord(check) || typeof check.id !== "string" || !ids.includes(check.id)) continue;
    if (typeof check.state !== "string" || !STATES.includes(check.state) || checks.some((c) => c.id === check.id)) continue;
    const latency = check.latencyMs;
    checks.push({
      id: check.id,
      state: check.state as CheckState,
      latencyMs:
        typeof latency === "number" && Number.isFinite(latency) && latency >= 0 && latency <= MAX_LATENCY_MS ? Math.round(latency) : null,
      detail: typeof check.detail === "string" && check.detail.length <= MAX_DETAIL_LENGTH ? check.detail : "",
    });
  }
  return { overall: summary.overall, checkedAt: summary.checkedAt, checks };
}

/** One plain sentence about the results: "All 5 checks pass." or "4 of 5 checks pass, 1 not checked." */
export function checksSummary(checks: readonly Pick<LiveCheck, "state">[]): string {
  const total = checks.length;
  if (total === 0) return "No check results yet.";
  const count = (state: CheckState) => checks.filter((c) => c.state === state).length;
  const up = count("up");
  if (up === total) return `All ${total} checks pass.`;
  const parts = [`${up} of ${total} checks pass`];
  const down = count("down");
  const degraded = count("degraded");
  const skipped = count("skipped");
  if (down > 0) parts.push(`${down} ${down === 1 ? "fails" : "fail"}`);
  if (degraded > 0) parts.push(`${degraded} with a warning`);
  if (skipped > 0) parts.push(`${skipped} not checked`);
  return `${parts.join(", ")}.`;
}
