"use client";

import * as React from "react";
import { useInView } from "motion/react";
import * as m from "motion/react-m";
import { useI18n } from "@/components/i18n/i18n-provider";
import { NumberTicker } from "@/components/motion/number-ticker";
import { HoverPopover } from "@/components/shared/hover-popover";
import { LiveDot } from "@/components/shared/live-dot";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { CHECK_TONE, MIN_LATENCY_SCALE_MS, latencyScale, latencyShare, type HealthTone } from "@/lib/tools-health";
import type { LiveCheck } from "@/lib/tools-status";
import type { CheckRowView } from "@/lib/tools-view";
import { cn } from "@/lib/utils";
import { useLiveReport } from "../live-report";
import { ProgramText } from "../program-text";

const WORD: Record<HealthTone, string> = {
  signal: "text-foreground",
  warn: "text-warning",
  down: "text-destructive",
  idle: "text-muted-foreground",
};

const BAR: Record<HealthTone, string> = {
  signal: "bg-primary",
  warn: "bg-warning",
  down: "bg-destructive",
  idle: "bg-muted-foreground/50",
};

/** A segment that is not passing is tinted, so a problem shows from across the page. */
const CELL: Record<HealthTone, string> = {
  signal: "",
  warn: "bg-warning/5",
  down: "bg-destructive/5",
  idle: "",
};

export interface CheckSegmentsProps {
  rows: readonly CheckRowView[];
  t: ToolsDictionary["checks"];
  className?: string;
}

/**
 * The five live checks as one strip of segments: each shows its state in words and color, its response time
 * (counted in, with a bar on a shared scale of at least one second) and its request. A segment opens on hover,
 * tap or Enter to what the check means and the result it last read. The bars grow once the strip is seen (as
 * the numbers count), then follow each new report. While a request is on its way a thin lime line sweeps the
 * strip's top edge.
 */
export function CheckSegments({ rows, t, className }: CheckSegmentsProps) {
  const { report, busy } = useLiveReport();
  const reduce = useReducedMotionAfterMount();
  const listRef = React.useRef<HTMLUListElement>(null);
  const seen = useInView(listRef, { once: true, amount: 0.3 });
  const scale = report ? latencyScale(report.checks) : MIN_LATENCY_SCALE_MS;

  return (
    <div className={cn("relative", className)}>
      <ul
        ref={listRef}
        aria-label={t.listLabel}
        className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-5"
      >
        {rows.map((row, i) => (
          <li key={row.id} className="bg-card sm:last:col-span-2 lg:last:col-span-1">
            <CheckSegment
              row={row}
              check={report?.checks.find((check) => check.id === row.id)}
              pending={report === null}
              scale={scale}
              grown={seen || reduce}
              index={i}
              t={t}
            />
          </li>
        ))}
      </ul>
      {busy && !reduce && (
        <span aria-hidden className="pointer-events-none absolute inset-x-4 top-0 block h-px overflow-hidden">
          <m.span
            className="block h-px w-1/3 bg-gradient-to-r from-transparent via-primary to-transparent"
            initial={{ x: "-100%" }}
            animate={{ x: "300%" }}
            transition={{ duration: 1.1, ease: "linear", repeat: Infinity }}
          />
        </span>
      )}
    </div>
  );
}

interface CheckSegmentProps {
  row: CheckRowView;
  check: LiveCheck | undefined;
  /** No report yet. */
  pending: boolean;
  scale: number;
  /** The strip has been seen (or motion is reduced): the bar shows its length; before that it waits at zero. */
  grown: boolean;
  index: number;
  t: ToolsDictionary["checks"];
}

function CheckSegment({ row, check, pending, scale, grown, index, t }: CheckSegmentProps) {
  const { lang } = useI18n();
  const tone: HealthTone = check ? CHECK_TONE[check.state] : "idle";
  // A report without this check (an older server) reads as "not checked".
  const word = check ? t.states[check.state] : pending ? t.states.pending : t.states.skipped;
  const latency = check?.latencyMs ?? null;
  const share = grown ? latencyShare(latency, scale) : 0;

  return (
    <HoverPopover
      side="top"
      triggerClassName={cn(
        "flex h-full min-h-[8rem] w-full flex-col gap-3 rounded-none p-5 text-left transition-colors duration-micro hover:bg-muted/40 focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=open]:bg-muted/40 sm:min-h-[11.5rem] sm:p-6",
        CELL[tone],
      )}
      trigger={
        <>
          <span className="block">
            <span className="block text-base font-medium text-foreground">{row.label}</span>
            <span lang="en" className="mt-1 block font-mono text-label text-muted-foreground">
              <ProgramText text={row.request} />
            </span>
          </span>
          <span className="order-first flex items-center justify-between gap-3">
            <span className={cn("flex items-center gap-2 text-sm font-medium", WORD[tone])}>
              <LiveDot tone={tone} pulse={pending} />
              {word}
            </span>
            <span className="font-mono text-sm text-foreground">
              <span className="sr-only">{t.responseSr} </span>
              {latency === null ? (
                <>
                  <span aria-hidden className="text-muted-foreground">
                    —
                  </span>
                  {!pending && <span className="sr-only">{t.none}</span>}
                </>
              ) : (
                <>
                  <NumberTicker value={latency} locale={lang} />
                  <span className="ml-0.5 text-muted-foreground">ms</span>
                </>
              )}
            </span>
          </span>
          <span aria-hidden className="mt-auto block h-1 overflow-hidden rounded-full bg-muted">
            <span
              className={cn("block h-full origin-left rounded-full transition-[transform,background-color] duration-long ease-out-expo motion-reduce:transition-none", BAR[tone])}
              style={{ transform: `scaleX(${share})`, transitionDelay: `${index * 60}ms` }}
            />
          </span>
        </>
      }
    >
      <p className="font-medium text-foreground">{row.label}</p>
      <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{row.meaning}</p>
      <dl className="mt-3 space-y-2.5 border-t border-border pt-3 text-xs">
        <div>
          <dt className="text-muted-foreground">{t.request}</dt>
          <dd lang="en" className="mt-0.5 font-mono text-foreground">
            <ProgramText text={row.request} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.result}</dt>
          <dd lang={check?.detail ? "en" : undefined} className="mt-0.5 font-mono text-foreground [overflow-wrap:anywhere]">
            {check?.detail || t.noResult}
          </dd>
        </div>
      </dl>
    </HoverPopover>
  );
}
