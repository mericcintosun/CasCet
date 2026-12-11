import type { CheckState } from "./status";
import type { GatewayHealth } from "./status-summary";
import type { LiveCheck } from "./tools-status";

/**
 * The numbers of the live status panel and the health strip on /tools, computed from a live report
 * (lib/tools-status.ts). Client-safe: type imports only, so lib/status.ts (server code) stays out of the bundle.
 */

/** A state as a tone of the page (components/shared/live-dot.tsx): lime passes, amber warns, red fails, gray is unknown. */
export type HealthTone = "signal" | "warn" | "down" | "idle";

export const CHECK_TONE: Readonly<Record<CheckState, HealthTone>> = {
  up: "signal",
  degraded: "warn",
  down: "down",
  skipped: "idle",
};

/** The panel's tone before a report arrives ("checking"), when none could be read ("unavailable"), and after. */
export const HEALTH_TONE: Readonly<Record<GatewayHealth | "checking" | "unavailable", HealthTone>> = {
  checking: "idle",
  unavailable: "idle",
  operational: "signal",
  degraded: "warn",
  down: "down",
};

/** How many checks pass. */
export function passingCount(checks: readonly Pick<LiveCheck, "state">[]): number {
  return checks.filter((check) => check.state === "up").length;
}

/** The median response time of the checks that got an answer, in whole ms; null when none did. */
export function medianLatency(checks: readonly Pick<LiveCheck, "latencyMs">[]): number | null {
  const times = checks.flatMap((check) => (check.latencyMs === null ? [] : [check.latencyMs])).sort((a, b) => a - b);
  if (times.length === 0) return null;
  const middle = Math.floor(times.length / 2);
  return times.length % 2 === 1 ? times[middle]! : Math.round((times[middle - 1]! + times[middle]!) / 2);
}

/** The smallest full scale of the latency bars, in ms. */
export const MIN_LATENCY_SCALE_MS = 1_000;
const SCALE_STEP_MS = 500;

/** The full scale of the latency bars: 1 s, or the slowest answer rounded up to the next half second. */
export function latencyScale(checks: readonly Pick<LiveCheck, "latencyMs">[]): number {
  const slowest = Math.max(0, ...checks.map((check) => check.latencyMs ?? 0));
  return Math.max(MIN_LATENCY_SCALE_MS, Math.ceil(slowest / SCALE_STEP_MS) * SCALE_STEP_MS);
}

/** The thinnest bar drawn for a check that answered, as a share of the scale, so a 3 ms answer still shows. */
const MIN_SHARE = 0.02;

/** A latency bar's length as a share of the scale (0..1); 0 for a check that got no answer. */
export function latencyShare(latencyMs: number | null, scaleMs: number): number {
  if (latencyMs === null || !(scaleMs > 0)) return 0;
  return Math.min(1, Math.max(MIN_SHARE, latencyMs / scaleMs));
}
