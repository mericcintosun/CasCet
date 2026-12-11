"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { useInView, useReducedMotion } from "motion/react";
import { DURATION, EASE } from "@/lib/motion/tokens";
import type { SettleScale } from "@/lib/seller-pricing";

export interface SettleBarProps {
  scale: SettleScale;
  /** "median" in the page's language: the word over the median tick. */
  medianLabel: string;
  /** The unit after a number of seconds ("s", "sn"). */
  unit: string;
  /** What the axis measures, for screen readers (the bar is drawn; the sentence under it says the numbers). */
  axisLabel: string;
  className?: string;
}

/**
 * The settle times as a range on a seconds axis: teal from the fastest to the slowest payment (settlement on Casper
 * is the teal of the site), a tick at the median. It grows in from the fastest time once it scrolls into view; the
 * server HTML and reduced motion show it complete.
 */
export function SettleBar({ scale, medianLabel, unit, axisLabel, className }: SettleBarProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, amount: 0.8 });
  const [armed, setArmed] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!reduce && el && el.getBoundingClientRect().top > window.innerHeight * 0.92) setArmed(true);
  }, [reduce]);

  const shown = !armed || inView;
  const at = (percent: number) => ({ left: `${percent}%` });

  return (
    <div ref={ref} role="img" aria-label={axisLabel} className={className}>
      <div className="relative h-6">
        <m.span
          className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap font-mono text-label text-foreground"
          style={at(scale.median)}
          initial={false}
          animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 4 }}
          transition={{ duration: DURATION.base, ease: EASE.out, delay: shown && armed ? 0.55 : 0 }}
        >
          {medianLabel}
        </m.span>
      </div>
      <div className="relative h-2 rounded-full bg-muted">
        <m.div
          className="absolute inset-y-0 origin-left rounded-full bg-flow"
          style={{ left: `${scale.start}%`, width: `${scale.width}%` }}
          initial={false}
          animate={{ scaleX: shown ? 1 : 0 }}
          transition={{ duration: DURATION.long, ease: EASE.out }}
        />
        <m.div
          className="absolute -top-1.5 h-5 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={at(scale.median)}
          initial={false}
          animate={{ opacity: shown ? 1 : 0, scaleY: shown ? 1 : 0.3 }}
          transition={{ duration: DURATION.base, ease: EASE.out, delay: shown && armed ? 0.45 : 0 }}
        />
      </div>
      <div aria-hidden className="relative mt-2 h-4 font-mono text-label text-muted-foreground">
        {scale.ticks.map((tick, i) => (
          <span
            key={tick}
            className={i === 0 ? "absolute left-0" : i === scale.ticks.length - 1 ? "absolute right-0" : "absolute -translate-x-1/2"}
            style={i === 0 || i === scale.ticks.length - 1 ? undefined : at((tick / scale.axisMax) * 100)}
          >
            {i === scale.ticks.length - 1 ? `${tick} ${unit}` : tick}
          </span>
        ))}
      </div>
    </div>
  );
}
