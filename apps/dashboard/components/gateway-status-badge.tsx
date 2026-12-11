"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { formatUtcTime } from "@/lib/format-date";
import { readStatusSummary, type GatewayHealth } from "@/lib/status-summary";
import { cn } from "@/lib/utils";

/** How often the badge asks /api/status again while the tab is visible. */
export const STATUS_POLL_MS = 60_000;

/** "checking" until the first answer; "unavailable" when no answer could be read at all. */
type BadgeState = GatewayHealth | "checking" | "unavailable";

const VIEW: Record<BadgeState, { text: string; variant: "secondary" | "success" | "warning" | "destructive" }> = {
  checking: { text: "Checking", variant: "secondary" },
  unavailable: { text: "Status unavailable", variant: "secondary" },
  operational: { text: "Live", variant: "success" },
  degraded: { text: "Degraded", variant: "warning" },
  down: { text: "Down", variant: "destructive" },
};

export interface GatewayStatusBadgeProps {
  /** Names the gateway for screen readers, before the state ("Public test gateway: Live"). */
  label?: string;
  className?: string;
}

/**
 * Live state of the public test gateway, from /api/status (lib/status.ts):
 * a Badge "Live", "Degraded" or "Down" and "checked hh:mm UTC", or "Checking"
 * until the first answer. It asks again every minute while the tab is visible,
 * so the page around it can stay static. The server render and the first
 * client render show "Checking"; the time is formatted on the client after
 * mount, in UTC, so hydration never mismatches. A failed request (an HTTP
 * error such as 429, a network error, a body that is not a report) keeps the
 * last answer, because it says nothing about the gateway; with no answer yet,
 * the badge says "Status unavailable" instead of checking forever.
 *
 * Only the state is a live region, so a screen reader hears a change of state,
 * not every new check time. Renders a <div>: place it in a block context, not
 * inside a <p>.
 */
export function GatewayStatusBadge({ label = "Public test gateway", className }: GatewayStatusBadgeProps) {
  const [health, setHealth] = React.useState<BadgeState>("checking");
  const [checkedAt, setCheckedAt] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    let lastRun = 0;
    let controller: AbortController | undefined;

    const load = async () => {
      lastRun = Date.now();
      controller?.abort();
      const current = new AbortController();
      controller = current;
      // No answer could be read: say so once, but never hide an answer already shown.
      const failed = () => {
        if (active && !current.signal.aborted) setHealth((shown) => (shown === "checking" ? "unavailable" : shown));
      };
      try {
        const res = await fetch("/api/status", { cache: "no-store", headers: { accept: "application/json" }, signal: current.signal });
        if (!res.ok) return failed();
        const summary = readStatusSummary(await res.json());
        if (!active || current.signal.aborted) return;
        if (summary === null) return failed();
        setHealth(summary.overall);
        setCheckedAt(summary.checkedAt);
      } catch {
        // Network error or invalid JSON; an abort (a newer request, or the page leaving) is not a failure.
        failed();
      }
    };

    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, STATUS_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRun >= STATUS_POLL_MS) void load();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      controller?.abort();
    };
  }, []);

  const view = VIEW[health];
  return (
    <div className={cn("inline-flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      <div role="status" aria-live="polite" aria-atomic="true" className="inline-flex">
        <span className="sr-only">{label}: </span>
        <Badge variant={view.variant}>{view.text}</Badge>
      </div>{" "}
      {checkedAt && (
        <span className="text-xs text-muted-foreground">
          checked <time dateTime={checkedAt}>{formatUtcTime(checkedAt)}</time>
        </span>
      )}
    </div>
  );
}
