"use client";

import * as React from "react";
import { RotateCw } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { MediaFrame } from "@/components/motion/media-frame";
import { LiveDot } from "@/components/shared/live-dot";
import { Button } from "@/components/ui/button";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { HEALTH_TONE, type HealthTone } from "@/lib/tools-health";
import { localClockTime } from "@/lib/tools-status";
import { cn } from "@/lib/utils";
import { LEDGER_IMAGE } from "../ledger-image";
import { useLiveReport, usePanelHealth } from "../live-report";

const WORD: Record<HealthTone, string> = {
  signal: "text-primary",
  warn: "text-warning",
  down: "text-destructive",
  idle: "text-stage-foreground",
};

export interface LiveStatusPanelProps {
  /** The checked gateway's name in the page's language. */
  name: string;
  t: ToolsDictionary["status"];
}

/**
 * The header's live status: the gateway's name, its state in one big word with its dot, the same state in one
 * plain sentence (a polite live region), when it was checked on the visitor's clock and "Check again". The word crossfades to each new
 * state. Dark theme from lg: a frosted stage over the header's ledger backdrop. Light theme, and dark below lg: a
 * framed stage panel with the ledger image inside, so the page itself stays light and no image runs under the lead.
 * "Check again" stays focusable while a request is on its way (aria-disabled), so keyboard focus never drops.
 */
export function LiveStatusPanel({ name, t }: LiveStatusPanelProps) {
  const { report, busy, reload } = useLiveReport();
  const health = usePanelHealth();
  const tone = HEALTH_TONE[health];
  const time = report?.checkedAt ? localClockTime(report.checkedAt) : null;
  const nameId = React.useId();

  return (
    <div role="group" aria-labelledby={nameId} className="relative isolate overflow-hidden rounded-2xl ring-1 ring-border dark:ring-white/10">
      <MediaFrame
        src={LEDGER_IMAGE.src}
        width={LEDGER_IMAGE.width}
        height={LEDGER_IMAGE.height}
        sizes="(min-width: 1024px) 40vw, 100vw"
        position={LEDGER_IMAGE.position}
        framed="never"
        className="!absolute inset-0 -z-10 lg:dark:hidden"
      />
      <div className="dark relative bg-gradient-to-t from-stage from-45% via-stage/85 to-stage/40 p-6 text-stage-foreground sm:p-8 lg:dark:bg-stage/70 lg:dark:bg-none lg:dark:backdrop-blur-md">
        <p id={nameId} className="text-sm text-stage-muted">
          {name}
        </p>
        <div role="status" aria-live="polite" aria-atomic="true" aria-busy={busy} className="relative mt-6 min-h-[6.5rem]">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.div
              key={health}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: DURATION.base, ease: EASE.standard }}
            >
              <p className={cn("flex items-center gap-3 text-4xl font-semibold tracking-tight sm:text-5xl", WORD[tone])}>
                <LiveDot tone={tone} pulse={health === "operational" || health === "checking"} className="scale-150" />
                {t.words[health]}
              </p>
              <p className="mt-3 text-pretty text-base leading-relaxed text-stage-foreground/85">{t.lines[health]}</p>
            </m.div>
          </AnimatePresence>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-stage-border pt-4">
          <p className="min-h-[1.3em] font-mono text-label text-stage-muted">
            {report?.checkedAt && time && (
              <time key={report.checkedAt} dateTime={report.checkedAt} className="-mx-1 rounded px-1 motion-safe:animate-line-flash">
                {format(t.checkedAt, { time })}
              </time>
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) reload();
            }}
            className={cn("gap-1.5 bg-transparent", busy && "cursor-progress opacity-70")}
          >
            <RotateCw aria-hidden className={cn("h-3.5 w-3.5", busy && "motion-safe:animate-spin")} />
            {t.refresh}
          </Button>
        </div>
      </div>
    </div>
  );
}
