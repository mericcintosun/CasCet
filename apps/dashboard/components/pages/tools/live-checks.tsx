"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, CircleDashed, Loader2, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatUtcTime } from "@/lib/format-date";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import type { CheckState } from "@/lib/status";
import type { GatewayHealth } from "@/lib/status-summary";
import { checksSummaryText } from "@/lib/tools-checks-view";
import { LIVE_CHECKS_POLL_MS, readLiveReport, type LiveCheck, type LiveReport } from "@/lib/tools-status";
import type { CheckRowView } from "@/lib/tools-view";
import { cn } from "@/lib/utils";

const STATE: Record<CheckState, { variant: "success" | "warning" | "destructive" | "secondary"; icon: LucideIcon }> = {
  up: { variant: "success", icon: CircleCheck },
  degraded: { variant: "warning", icon: TriangleAlert },
  down: { variant: "destructive", icon: CircleAlert },
  skipped: { variant: "secondary", icon: CircleDashed },
};

/** The old /status overall card, tinted by state. */
const OVERALL: Record<GatewayHealth | "pending", { box: string; icon: LucideIcon }> = {
  operational: { box: "border-success/40 bg-success/5 text-success", icon: CircleCheck },
  degraded: { box: "border-warning/40 bg-warning/5 text-warning", icon: TriangleAlert },
  down: { box: "border-destructive/40 bg-destructive/5 text-destructive", icon: CircleAlert },
  pending: { box: "border-border bg-card text-muted-foreground", icon: CircleDashed },
};

/** The last report this page read, so reopening the panel soon after shows it without asking again. */
let kept: { at: number; report: LiveReport } | undefined;

function Latency({ check, none }: { check: LiveCheck | undefined; none: string }) {
  if (check?.latencyMs == null) {
    return (
      <>
        <span aria-hidden>—</span>
        <span className="sr-only">{none}</span>
      </>
    );
  }
  return <>{check.latencyMs} ms</>;
}

function Result({ check, states }: { check: LiveCheck | undefined; states: ToolsDictionary["checks"]["states"] }) {
  if (!check) return <span aria-hidden className="text-xs text-muted-foreground">—</span>;
  const state = STATE[check.state];
  const Icon = state.icon;
  return (
    <>
      <Badge variant={state.variant} className="gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3" aria-hidden /> {states[check.state]}
      </Badge>
      {check.detail && (
        // The API's detail is program text in English.
        <div lang="en" className="mt-1.5 max-w-[18rem] text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {check.detail}
        </div>
      )}
    </>
  );
}

/**
 * The results of the gateway's live checks, read from /api/status when the "Live checks" fold opens (Radix mounts
 * it then) and every minute while it stays open and the tab is visible: the old /status overall card, then the
 * checks table. Names and meanings come in as props (`rows`, `t`); only the results come from the report.
 */
export function LiveChecks({ rows, ttlMs, t }: { rows: readonly CheckRowView[]; ttlMs: number; t: ToolsDictionary["checks"] }) {
  const [report, setReport] = React.useState<LiveReport | null>(() => kept?.report ?? null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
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
  const summary = report ? checksSummaryText(report.checks, t.summary) : failed ? t.failedLoad : t.loading;
  const overall = OVERALL[report ? report.overall : "pending"];
  const OverallIcon = pending ? Loader2 : overall.icon;
  const time = report?.checkedAt ? formatUtcTime(report.checkedAt) : null;

  return (
    <div aria-busy={pending} className="space-y-4">
      <div className={cn("flex flex-wrap items-center gap-4 rounded-lg border p-4 sm:p-5", overall.box)}>
        <OverallIcon aria-hidden className={cn("h-7 w-7 shrink-0", pending && "animate-spin")} />
        <div className="min-w-0 flex-1">
          <p role="status" className="text-lg font-semibold">
            {summary}
          </p>
          {report?.checkedAt && time && (
            <p className="text-sm text-muted-foreground">
              <time dateTime={report.checkedAt}>{format(t.checkedAt, { time })}</time>
            </p>
          )}
        </div>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => reload.current()}>
          {t.refresh}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <caption className="sr-only">{t.caption}</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">{t.colCheck}</TableHead>
              <TableHead scope="col">{t.colResult}</TableHead>
              <TableHead scope="col" className="hidden text-right sm:table-cell">
                {t.colTime}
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
                    <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{row.meaning}</div>
                    <div lang="en" className="mt-1 font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                      {row.request}
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <Result check={check} states={t.states} />
                    <div className="mt-1 text-xs tabular-nums text-muted-foreground sm:hidden">
                      <span className="sr-only">{t.responseSr} </span>
                      <Latency check={check} none={t.none} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-right align-top font-mono text-xs tabular-nums text-muted-foreground sm:table-cell">
                    <Latency check={check} none={t.none} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
