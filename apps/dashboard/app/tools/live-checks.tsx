"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CheckState } from "@/lib/status";
import { formatUtcTime } from "@/lib/status-summary";
import { LIVE_CHECKS_POLL_MS, checksSummary, readLiveReport, type LiveCheck, type LiveReport } from "@/lib/tools-status";

/** One check as people read it (CHECK_INFO in lib/status.ts, passed in by the server page). */
export interface CheckRow {
  id: string;
  label: string;
  meaning: string;
  request: string;
}

const STATE: Record<CheckState, { label: string; variant: "success" | "warning" | "destructive" | "secondary"; icon: LucideIcon }> = {
  up: { label: "passing", variant: "success", icon: CircleCheck },
  degraded: { label: "warning", variant: "warning", icon: TriangleAlert },
  down: { label: "failing", variant: "destructive", icon: CircleAlert },
  skipped: { label: "not checked", variant: "secondary", icon: CircleDashed },
};

/** The last report this page read, kept while it is open, so reopening the panel soon after shows it without asking again. */
let kept: { at: number; report: LiveReport } | undefined;

function Latency({ check }: { check: LiveCheck | undefined }) {
  if (check?.latencyMs == null) {
    return (
      <>
        <span aria-hidden>—</span>
        <span className="sr-only">none</span>
      </>
    );
  }
  return <>{check.latencyMs} ms</>;
}

function Result({ check, pending }: { check: LiveCheck | undefined; pending: boolean }) {
  if (!check) return <span className="text-xs text-muted-foreground">{pending ? "checking…" : "no result"}</span>;
  const state = STATE[check.state];
  const Icon = state.icon;
  return (
    <>
      <Badge variant={state.variant} className="gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3" aria-hidden /> {state.label}
      </Badge>
      {check.detail && <div className="mt-1.5 max-w-[18rem] text-xs text-muted-foreground [overflow-wrap:anywhere]">{check.detail}</div>}
    </>
  );
}

/**
 * The results of the gateway's live checks, read from /api/status when the
 * "Live checks" panel opens (Radix mounts it then) and again every minute while
 * it is open and the tab is visible. The check names and descriptions are
 * static; only the results come from the report. A failed refresh keeps the
 * last results, as the live badge does.
 */
export function LiveChecks({ rows, ttlMs }: { rows: readonly CheckRow[]; ttlMs: number }) {
  const [report, setReport] = React.useState<LiveReport | null>(() => kept?.report ?? null);
  const [failed, setFailed] = React.useState(false);
  const reload = React.useRef<() => void>(() => {});
  const ids = React.useMemo(() => rows.map((row) => row.id), [rows]);

  React.useEffect(() => {
    let active = true;
    let lastRun = kept?.at ?? 0;
    let controller: AbortController | undefined;

    const load = async () => {
      lastRun = Date.now();
      controller?.abort();
      const current = new AbortController();
      controller = current;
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
      }
    };
    reload.current = () => void load();

    if (Date.now() - lastRun >= ttlMs) void load();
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
  }, [ids, ttlMs]);

  const pending = report === null && !failed;
  const summary = report ? checksSummary(report.checks) : failed ? "The live checks could not be loaded just now." : "Checking the gateway…";

  return (
    <div aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p role="status" className="text-sm font-medium text-foreground">
          {summary}
        </p>
        {report?.checkedAt && (
          <p className="text-xs text-muted-foreground">
            Checked <time dateTime={report.checkedAt}>{formatUtcTime(report.checkedAt)}</time>
          </p>
        )}
        {failed && report === null && (
          <Button type="button" variant="outline" size="sm" onClick={() => reload.current()}>
            Try again
          </Button>
        )}
      </div>

      <Table className="mt-3">
        <caption className="sr-only">Live checks of the gateway, with their result and response time</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col">Check</TableHead>
            <TableHead scope="col">Result</TableHead>
            <TableHead scope="col" className="hidden text-right sm:table-cell">
              Response time
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const check = report?.checks.find((c) => c.id === row.id);
            return (
              <TableRow key={row.id} className="hover:bg-transparent">
                <TableCell className="align-top">
                  <div className="font-medium text-foreground">{row.label}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{row.meaning}</div>
                  <div className="mt-1 font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{row.request}</div>
                </TableCell>
                <TableCell className="align-top">
                  <Result check={check} pending={pending} />
                  <div className="mt-1 text-xs tabular-nums text-muted-foreground sm:hidden">
                    <span className="sr-only">Response time: </span>
                    <Latency check={check} />
                  </div>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-right align-top tabular-nums text-muted-foreground sm:table-cell">
                  <Latency check={check} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
