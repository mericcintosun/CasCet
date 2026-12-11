"use client";

import * as React from "react";
import * as m from "motion/react-m";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { EASE } from "@/lib/motion/tokens";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import type { SETTLE_TIMES } from "@/lib/sell-content";

/** The axis runs to the next multiple of five seconds past the slowest payment, with a tick every five. */
const TICK_SECONDS = 5;

export interface SettleStripProps {
  t: SellDictionary["steps"]["paid"];
  settle: typeof SETTLE_TIMES;
  /** Draw the range in (a visitor opened the step); otherwise it stands still. */
  play: boolean;
}

/**
 * How long a paid call waits for its settlement on Casper: the measured range (4 to 14 s) as a teal band on a
 * seconds axis, with the median as a tick, and the sentence that says the same in words.
 */
export function SettleStrip({ t, settle, play }: SettleStripProps) {
  const reduce = useReducedMotionAfterMount();
  const animate = play && !reduce;
  const axis = Math.ceil((settle.maxSeconds + 1) / TICK_SECONDS) * TICK_SECONDS;
  const ticks = Array.from({ length: axis / TICK_SECONDS + 1 }, (_, i) => i * TICK_SECONDS);
  const at = (seconds: number) => `${(seconds / axis) * 100}%`;
  const seconds = (n: number) => format(t.seconds, { n });

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium text-stage-foreground">{t.settleTitle}</p>
        <p className="font-mono text-xs tabular-nums text-flow">
          {t.median} {seconds(settle.medianSeconds)}
        </p>
      </div>
      <div aria-hidden className="relative mt-5 h-6">
        <div className="absolute inset-x-0 top-[11px] h-px bg-border" />
        <m.div
          className="absolute top-[7px] h-2.5 origin-left rounded-full bg-flow/25 ring-1 ring-flow/70"
          style={{ left: at(settle.minSeconds), width: at(settle.maxSeconds - settle.minSeconds) }}
          initial={animate ? { scaleX: 0, opacity: 0 } : false}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: EASE.out, delay: 0.15 }}
        />
        <m.div
          className="absolute top-0 h-6 w-0.5 -ml-px rounded-full bg-flow shadow-[0_0_12px_hsl(var(--flow)/0.8)]"
          style={{ left: at(settle.medianSeconds) }}
          initial={animate ? { opacity: 0, y: -6 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE.out, delay: 0.8 }}
        />
      </div>
      <div aria-hidden className="relative mt-1.5 h-4 font-mono text-[11px] tabular-nums text-stage-muted">
        {ticks.map((tick, i) => (
          <span
            key={tick}
            className="absolute top-0 whitespace-nowrap"
            style={{ left: at(tick), transform: i === 0 ? "none" : i === ticks.length - 1 ? "translateX(-100%)" : "translateX(-50%)" }}
          >
            {seconds(tick)}
          </span>
        ))}
      </div>
      <p className="mt-4 text-pretty text-xs leading-relaxed text-stage-muted">
        {format(t.settle, { min: settle.minSeconds, max: settle.maxSeconds, median: settle.medianSeconds, count: settle.payments })}
      </p>
    </div>
  );
}
