"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { formatUtcTime } from "@/lib/format-date";
import { format } from "@/lib/i18n/format";
import { readStatusSummary, type GatewayHealth } from "@/lib/status-summary";
import { cn } from "@/lib/utils";

/** How often the badge asks /api/status again while the tab is visible. */
const STATUS_POLL_MS = 60_000;

type BadgeState = GatewayHealth | "checking" | "unavailable";

const VARIANT: Record<BadgeState, "secondary" | "success" | "warning" | "destructive"> = {
  checking: "secondary",
  unavailable: "secondary",
  operational: "success",
  degraded: "warning",
  down: "destructive",
};

/**
 * Live state of the public test gateway from /api/status (the five checks of lib/status.ts, fee payer
 * included), ported from the redesign's components/gateway-status-badge.tsx with the words from
 * common.ui.gatewayStatus. "Checking" until the first answer; a failed request keeps the last answer and,
 * with none yet, says "Status unavailable". Asks again every minute while the tab is visible. Renders a <div>.
 */
export function GatewayStatusBadge({ label, className }: { label: string; className?: string }) {
  const { ui } = useI18n();
  const words = ui.gatewayStatus;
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

  const time = checkedAt ? formatUtcTime(checkedAt) : null;
  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-x-2 gap-y-1", className)}>
      <div role="status" aria-live="polite" aria-atomic="true" className="inline-flex">
        <span className="sr-only">{label}: </span>
        <Badge variant={VARIANT[health]} className="gap-1.5 font-mono text-[11px]">
          {health === "operational" && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />}
          {words[health]}
        </Badge>
      </div>
      {checkedAt && time && (
        <span className="font-mono text-[11px] text-muted-foreground">
          <time dateTime={checkedAt}>{format(words.checkedAt, { time })}</time>
        </span>
      )}
    </div>
  );
}
