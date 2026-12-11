import type { CheckState } from "./status";
import { readStatusSummary, type GatewayHealth } from "./status-summary";

/**
 * The /api/status report as /tools reads it in the browser (components/pages/tools/live-report.tsx). Read
 * defensively, like the live badge: only known check ids and states, bounded numbers, short details and
 * strictly formatted versions are kept, so the page never shows something the report does not say. Imports
 * only types from lib/status.ts, which is server code.
 */

/** How often the page asks /api/status again while the tab is visible. */
export const LIVE_CHECKS_POLL_MS = 60_000;

export interface LiveCheck {
  id: string;
  state: CheckState;
  /** Round-trip time in ms; null when there was no answer or the check did not run. */
  latencyMs: number | null;
  detail: string;
}

/** What the checks learned about the gateway itself; null where the report says nothing valid. */
export interface LiveFacts {
  /** The gateway's own version ("0.1.1"), from its MCP initialize answer. */
  gatewayVersion: string | null;
  /** The x402 version of its discovery document (2). */
  x402Version: number | null;
}

export interface LiveReport {
  overall: GatewayHealth;
  /** ISO time the checks finished, or null when the report has no valid one. */
  checkedAt: string | null;
  checks: LiveCheck[];
  facts: LiveFacts;
}

const STATES: readonly string[] = ["up", "degraded", "down", "skipped"];
/** Checks read at most; a report has five. */
const MAX_CHECKS = 20;
/** Longest detail shown; the server writes one short sentence. */
const MAX_DETAIL_LENGTH = 300;
/** Longest believable response time: the server gives up on a request after seconds. */
const MAX_LATENCY_MS = 600_000;
/** A version as lib/status.ts accepts it from the gateway. */
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/;
/** Highest x402 version believed (the protocol is at 2). */
const MAX_X402_VERSION = 99;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFacts(value: unknown): LiveFacts {
  const facts = isRecord(value) ? value : {};
  const version = facts.gatewayVersion;
  const x402 = facts.x402Version;
  return {
    gatewayVersion: typeof version === "string" && VERSION.test(version) ? version : null,
    x402Version: typeof x402 === "number" && Number.isSafeInteger(x402) && x402 >= 1 && x402 <= MAX_X402_VERSION ? x402 : null,
  };
}

/**
 * The checks of an /api/status body whose id is one of `ids` (once each, in the report's order), with its
 * overall state, time and facts; null when the body is not a status report.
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
  return { overall: summary.overall, checkedAt: summary.checkedAt, checks, facts: readFacts(body.facts) };
}
