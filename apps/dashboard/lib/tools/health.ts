import type { CheckState } from "../status/report";
import type { GatewayHealth } from "../status/summary";
import type { PriceState } from "./page";

/**
 * The states of /tools in tones and words, from a live report (lib/tools/status.ts). Client-safe: type imports
 * only, so lib/status/check.ts (server code) stays out of the bundle.
 */

/** A state as a tone of the page (components/shared/live-dot.tsx): lime passes, amber warns, red fails, gray is unknown. */
export type HealthTone = "signal" | "warn" | "down" | "idle";

export const CHECK_TONE: Readonly<Record<CheckState, HealthTone>> = {
  up: "signal",
  degraded: "warn",
  down: "down",
  skipped: "idle",
};

/** The page's state before a report arrives ("checking"), when none could be read ("unavailable"), and after. */
export type PanelHealth = GatewayHealth | "checking" | "unavailable";

export const HEALTH_TONE: Readonly<Record<PanelHealth, HealthTone>> = {
  checking: "idle",
  unavailable: "idle",
  operational: "signal",
  degraded: "warn",
  down: "down",
};

/**
 * Whether one tool shows as online: the gateway lists it, and the live report (once there is one) does not say
 * the gateway is down. Before a report, a tool whose prices could not be read shows as offline.
 */
export function toolOnline(price: PriceState, health: PanelHealth): boolean {
  if (price === "notOffered") return false;
  if (health === "checking" || health === "unavailable") return price !== "unread";
  return health !== "down";
}
