"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { formatUtcTime } from "@/lib/format-date";
import { format } from "@/lib/i18n/format";
import { readStatusSummary, type GatewayHealth } from "@/lib/status-summary";
import { cn } from "@/lib/utils";

/** How often the badge asks /api/status again while the tab is visible. */
export const STATUS_POLL_MS = 60_000;

type BadgeState = GatewayHealth | "checking" | "unavailable";

/** The old glowing card's live indicator (mono text and a pulsing dot), tinted by state. */
const TONE: Record<BadgeState, { text: string; dot: string; pulse: boolean }> = {
  checking: { text: "text-muted-foreground", dot: "bg-muted-foreground", pulse: true },
  unavailable: { text: "text-muted-foreground", dot: "bg-muted-foreground", pulse: false },
  operational: { text: "text-primary", dot: "bg-primary", pulse: true },
  degraded: { text: "text-warning", dot: "bg-warning", pulse: true },
  down: { text: "text-destructive", dot: "bg-destructive", pulse: false },
};

/**
 * Live state of the public test gateway, from /api/status: "Live", "Degraded" or "Down" plus "checked hh:mm UTC",
 * or "Checking" until the first answer. It asks again every minute while the tab is visible. A failed request keeps
 * the last answer; with no answer at all it says "Status unavailable". Only the state is a live region.
 * Words come from common.ui.gatewayStatus; `label` names the gateway for screen readers.
 */
export function GatewayStatusBadge({ label, className }: { label: string; className?: string }) {
  const { ui } = useI18n();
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

  const tone = TONE[health];
  const time = checkedAt ? formatUtcTime(checkedAt) : null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]", className)}>
      <div role="status" aria-live="polite" aria-atomic="true" className={cn("flex items-center gap-1.5", tone.text)}>
        <span className="sr-only">{label}: </span>
        <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", tone.dot, tone.pulse && "animate-pulse")} />
        {ui.gatewayStatus[health]}
      </div>
      {checkedAt && time && (
        <span className="text-muted-foreground">
          <time dateTime={checkedAt}>{format(ui.gatewayStatus.checkedAt, { time })}</time>
        </span>
      )}
    </div>
  );
}
