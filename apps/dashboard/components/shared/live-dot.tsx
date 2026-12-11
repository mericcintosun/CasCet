import * as React from "react";
import { cn } from "@/lib/utils";

/** signal: live / paid (lime). warn: degraded or refused (amber). down: failing (red). idle: unknown (gray). */
export type LiveDotTone = "signal" | "warn" | "down" | "idle";

const FILL: Record<LiveDotTone, string> = {
  signal: "bg-primary",
  warn: "bg-warning",
  down: "bg-destructive",
  idle: "bg-muted-foreground",
};

/**
 * A state dot with an expanding ring while something is live. Decorative: the state must also be written next
 * to it in words (WCAG 1.4.1). Reduced motion stops the ring (globals.css).
 *
 *   <LiveDot tone="signal" /> {ui.gatewayStatus.operational}
 */
export function LiveDot({ tone = "signal", pulse = true, className }: { tone?: LiveDotTone; pulse?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-flex h-2 w-2 shrink-0", className)}>
      {pulse && <span className={cn("absolute inset-0 animate-ring-pulse rounded-full", FILL[tone])} />}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", FILL[tone])} />
    </span>
  );
}
