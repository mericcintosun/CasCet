"use client";

import * as React from "react";
import type { PanelHealth } from "@/lib/tools/health";
import { LIVE_CHECKS_POLL_MS, readLiveReport, type LiveReport } from "@/lib/tools/status";

export interface LiveReportState {
  /** The last report read, or null before the first answer. */
  report: LiveReport | null;
  /** The last request failed; `report` (if any) is the one before it. */
  failed: boolean;
  /** A request is on its way. */
  busy: boolean;
  /** Ask /api/status again now (the "Check again" button). */
  reload: () => void;
}

const LiveReportContext = React.createContext<LiveReportState | null>(null);

/** The last report this page read, so coming back to /tools soon after shows it without asking again. */
let kept: { at: number; report: LiveReport } | undefined;

export interface LiveReportProviderProps {
  /** The check ids the page knows (lib/status/report.ts CHECK_IDS); anything else in the report is dropped. */
  ids: readonly string[];
  /** How long the server reuses a report (STATUS_TTL_MS): a kept report younger than this is shown as is. */
  ttlMs: number;
  /** False when no listed gateway has live checks: nothing is fetched. */
  enabled?: boolean;
  children: React.ReactNode;
}

/**
 * Reads the public test gateway's live checks from /api/status once for the whole page (the header's status
 * panel, the tools' online dots and the checks in the setup details share it), then every minute while the tab is visible and again when the tab
 * comes back. A failed request keeps the last report. The server HTML has no report: the page renders the
 * "checking" state first and fills in once the browser has an answer.
 */
export function LiveReportProvider({ ids, ttlMs, enabled = true, children }: LiveReportProviderProps) {
  const [report, setReport] = React.useState<LiveReport | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const reloadRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    let lastRun = 0;
    let controller: AbortController | undefined;

    const load = async () => {
      lastRun = Date.now();
      controller?.abort();
      const current = new AbortController();
      controller = current;
      setBusy(true);
      try {
        const res = await fetch("/api/status", { cache: "no-store", headers: { accept: "application/json" }, signal: current.signal });
        const next = res.ok ? readLiveReport(await res.json(), ids) : null;
        if (!active || current.signal.aborted) return;
        if (next === null) {
          setFailed(true);
          return;
        }
        kept = { at: Date.now(), report: next };
        setReport(next);
        setFailed(false);
      } catch {
        if (active && !current.signal.aborted) setFailed(true);
      } finally {
        if (active && controller === current) setBusy(false);
      }
    };
    reloadRef.current = () => void load();

    if (kept && Date.now() - kept.at < ttlMs) {
      lastRun = kept.at;
      setReport(kept.report);
    } else {
      void load();
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, LIVE_CHECKS_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRun >= LIVE_CHECKS_POLL_MS) void load();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      controller?.abort();
    };
  }, [enabled, ids, ttlMs]);

  const reload = React.useCallback(() => reloadRef.current(), []);
  const value = React.useMemo(() => ({ report, failed, busy, reload }), [report, failed, busy, reload]);
  return <LiveReportContext.Provider value={value}>{children}</LiveReportContext.Provider>;
}

/** The page's live report (LiveReportProvider in app/[lang]/tools/page.tsx). */
export function useLiveReport(): LiveReportState {
  const value = React.useContext(LiveReportContext);
  if (!value) throw new Error("useLiveReport() needs <LiveReportProvider> (app/[lang]/tools/page.tsx)");
  return value;
}

/** The page's state in one value: the report's overall state, or "checking" before it, "unavailable" when it failed. */
export function usePanelHealth(): PanelHealth {
  const { report, failed } = useLiveReport();
  return report ? report.overall : failed ? "unavailable" : "checking";
}
