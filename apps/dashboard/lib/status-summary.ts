/**
 * The part of an /api/status report that the live badge shows
 * (components/site/gateway-status-badge.tsx), read defensively: the badge runs in
 * the browser and must never show something the report does not say.
 */

export type GatewayHealth = "operational" | "degraded" | "down";

export interface StatusSummary {
  overall: GatewayHealth;
  /** ISO time the checks finished, or null when the report has no valid one. */
  checkedAt: string | null;
}

const HEALTH: readonly string[] = ["operational", "degraded", "down"];

/** The overall state and check time of an /api/status body; null when it is not a status report. */
export function readStatusSummary(body: unknown): StatusSummary | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { overall, checkedAt } = body as Record<string, unknown>;
  if (typeof overall !== "string" || !HEALTH.includes(overall)) return null;
  const valid = typeof checkedAt === "string" && !Number.isNaN(Date.parse(checkedAt));
  return { overall: overall as GatewayHealth, checkedAt: valid ? new Date(checkedAt).toISOString() : null };
}
