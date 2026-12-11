"use client";

import * as React from "react";
import { ArrowDown } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "@/components/i18n/i18n-provider";
import { MediaFrame } from "@/components/motion/media-frame";
import { NumberTicker } from "@/components/motion/number-ticker";
import { LiveDot } from "@/components/shared/live-dot";
import { formatUtcTime } from "@/lib/format-date";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { DURATION, EASE, staggerDelay } from "@/lib/motion/tokens";
import { CHECK_TONE, HEALTH_TONE, medianLatency, passingCount, type HealthTone } from "@/lib/tools-health";
import { cn } from "@/lib/utils";
import { LEDGER_IMAGE } from "../ledger-image";
import { useLiveReport } from "../live-report";

const BAR: Record<HealthTone, string> = {
  signal: "bg-primary",
  warn: "bg-warning",
  down: "bg-destructive",
  idle: "bg-stage-muted/40",
};

const WORD: Record<HealthTone, string> = {
  signal: "text-primary",
  warn: "text-warning",
  down: "text-destructive",
  idle: "text-stage-muted",
};

export interface LiveStatusPanelProps {
  /** The checked gateway's name in the page's language. */
  name: string;
  /** How many checks a report has (lib/status.ts CHECK_IDS), for "5/5" and the five bars. */
  total: number;
  /** The anchor of the health strip. */
  checksHref: string;
  t: ToolsDictionary["status"];
}

/**
 * The header's live instrument: the gateway's state in words (common.ui.gatewayStatus) with its dot, when it
 * was checked, how many checks pass, their median latency, one bar per check and the versions the checks
 * read. Numbers count to each new report; before the first one the panel says "Checking" and holds its size.
 * Dark theme from lg: a frosted stage over the header's ledger backdrop. Light theme, and dark below lg: a framed
 * stage panel with the ledger image inside, so the page itself stays light and no image runs under the lead.
 */
export function LiveStatusPanel({ name, total, checksHref, t }: LiveStatusPanelProps) {
  const { lang, ui } = useI18n();
  const { report, failed } = useLiveReport();
  const nameId = React.useId();
  const health = report ? report.overall : failed ? "unavailable" : "checking";
  const tone = HEALTH_TONE[health];
  const time = report?.checkedAt ? formatUtcTime(report.checkedAt) : null;
  const passing = report ? passingCount(report.checks) : 0;
  const median = report ? medianLatency(report.checks) : null;
  const facts = report?.facts;
  const states = report ? report.checks.map((check) => check.state) : [];

  return (
    <div role="group" aria-labelledby={nameId} className="relative isolate overflow-hidden rounded-2xl ring-1 ring-border dark:ring-white/10">
      <MediaFrame
        src={LEDGER_IMAGE.src}
        width={LEDGER_IMAGE.width}
        height={LEDGER_IMAGE.height}
        sizes="(min-width: 1024px) 40vw, 100vw"
        position={LEDGER_IMAGE.position}
        framed="never"
        priority
        className="!absolute inset-0 -z-10 lg:dark:hidden"
      />
      <div className="dark relative bg-gradient-to-t from-stage from-35% via-stage/85 to-stage/35 p-6 text-stage-foreground sm:p-7 lg:dark:bg-stage/70 lg:dark:bg-none lg:dark:backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p role="status" aria-live="polite" aria-atomic="true" className={cn("flex items-center gap-2 text-sm font-medium", WORD[tone])}>
            <span className="sr-only">{name}: </span>
            <LiveDot tone={tone} pulse={health === "operational" || health === "checking"} />
            {ui.gatewayStatus[health]}
          </p>
          {report?.checkedAt && time && (
            <p className="font-mono text-label text-stage-muted">
              <time key={report.checkedAt} dateTime={report.checkedAt} className="-mx-1 rounded px-1 motion-safe:animate-line-flash">
                {format(ui.gatewayStatus.checkedAt, { time })}
              </time>
            </p>
          )}
        </div>
        <p id={nameId} className="mt-1.5 text-sm text-stage-muted">
          {name}
        </p>

        <dl className="mt-8 grid grid-cols-2 gap-6">
          <div className="flex flex-col-reverse gap-1.5">
            <dt className="text-sm text-stage-muted">{t.passing}</dt>
            <dd className="font-mono text-4xl font-semibold tracking-tight">
              <Figure ready={report !== null}>
                <NumberTicker value={passing} locale={lang} />
                <span className="text-stage-muted">/{total}</span>
              </Figure>
            </dd>
          </div>
          <div className="flex flex-col-reverse gap-1.5">
            <dt className="text-sm text-stage-muted">{t.median}</dt>
            <dd className="font-mono text-4xl font-semibold tracking-tight">
              <Figure ready={median !== null}>
                <NumberTicker value={median ?? 0} locale={lang} />
                <span className="ml-1 text-lg font-medium text-stage-muted">ms</span>
              </Figure>
            </dd>
          </div>
        </dl>

        <div aria-hidden className="mt-6 grid grid-cols-5 gap-1.5">
          {Array.from({ length: total }, (_, i) => {
            const state = states[i];
            return (
              <m.span
                key={i}
                initial={false}
                animate={{ scaleX: state ? 1 : 0.35, opacity: state ? 1 : 0.5 }}
                transition={{ duration: DURATION.long, ease: EASE.out, delay: state ? staggerDelay(i) : 0 }}
                className={cn("h-1.5 origin-left rounded-full transition-colors duration-base", BAR[state ? CHECK_TONE[state] : "idle"])}
              />
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-stage-border pt-4">
          <p className="min-h-[1.3em] font-mono text-label text-stage-muted">
            {facts?.gatewayVersion && facts.x402Version !== null ? format(t.facts, { version: facts.gatewayVersion, x402: facts.x402Version }) : null}
          </p>
          <a
            href={checksHref}
            className="group inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-stage-foreground transition-colors duration-micro hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-stage"
          >
            {t.seeChecks}
            <ArrowDown aria-hidden className="h-3.5 w-3.5 transition-transform duration-short ease-out-expo group-hover:translate-y-0.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * A number that is not known yet: a dash in its place (same line height), and the ticker hidden from sight and
 * from screen readers (visibility), so it can count up from zero the moment the report arrives.
 */
function Figure({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  return (
    <span className="relative inline-flex items-baseline">
      <span className={cn("inline-flex items-baseline", !ready && "invisible")}>{children}</span>
      {!ready && (
        <span aria-hidden className="absolute left-0 text-stage-muted">
          —
        </span>
      )}
    </span>
  );
}
