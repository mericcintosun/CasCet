import type { CheckState } from "../status/report";
import { readStatusSummary, type GatewayHealth } from "../status/summary";

/**
 * The /api/status report as /tools reads it in the browser (components/pages/tools/live-report.tsx). Read
 * defensively, like the live badge: only known check ids and states are kept, so the page never shows
 * something the report does not say. Imports only types from lib/status/report.ts: lib/status/check.ts is
 * server code.
 */

/** How often the page asks /api/status again while the tab is visible. */
export const LIVE_CHECKS_POLL_MS = 60_000;

export interface LiveCheck {
  id: string;
  state: CheckState;
}

export interface LiveReport {
  overall: GatewayHealth;
  /** ISO time the checks finished, or null when the report has no valid one. */
  checkedAt: string | null;
  checks: LiveCheck[];
}

/**
 * When a report was checked, on the visitor's own clock: "23:06" (24-hour, in both languages). For the browser
 * only: the server renders no report, so the visitor's time zone never reaches the server HTML. `timeZone` is for
 * tests. Null for a value that is not a date.
 */
export function localClockTime(iso: string, timeZone?: string): string | null {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(time);
}

const STATES: readonly string[] = ["up", "degraded", "down", "skipped"];
/** Checks read at most; a report has five. */
const MAX_CHECKS = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The checks of an /api/status body whose id is one of `ids` (once each, in the report's order), with its
 * overall state and time; null when the body is not a status report.
 */
export function readLiveReport(body: unknown, ids: readonly string[]): LiveReport | null {
  const summary = readStatusSummary(body);
  if (summary === null || !isRecord(body)) return null;
  const checks: LiveCheck[] = [];
  for (const check of Array.isArray(body.checks) ? body.checks.slice(0, MAX_CHECKS) : []) {
    if (!isRecord(check) || typeof check.id !== "string" || !ids.includes(check.id)) continue;
    if (typeof check.state !== "string" || !STATES.includes(check.state) || checks.some((c) => c.id === check.id)) continue;
    checks.push({ id: check.id, state: check.state as CheckState });
  }
  return { overall: summary.overall, checkedAt: summary.checkedAt, checks };
}
