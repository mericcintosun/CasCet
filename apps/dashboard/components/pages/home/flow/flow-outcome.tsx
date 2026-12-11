"use client";

import * as React from "react";
import { TYPE_CPS, type FlowScenario } from "@/lib/flow/timeline";
import { tween } from "@/lib/motion/tween";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";

export interface FlowOutcomeProps {
  outcome: FlowScenario | null;
  /** The bridge's refusal line, English program output on one line (it wraps where the stage needs). */
  refusal: string;
  /** Type the refusal out when it appears (a playing run); otherwise it shows whole. */
  animate: boolean;
  /** Announce outcomes (the visitor started the run); auto-played runs stay quiet for screen readers. */
  announce: boolean;
  t: FlowDictionary;
  className?: string;
}

const CELL = "[grid-area:1/1]";

/**
 * The line under the canvas: a hint while a run plays, then its outcome. A refused run types the bridge's exact
 * refusal (lang="en", amber) above the translated sentence; screen readers get the whole line at once. Every
 * state also sits invisibly in the same grid cell, so the box is as tall as the tallest one at any width and
 * nothing under the stage moves when the runs alternate.
 */
export function FlowOutcome({ outcome, refusal, animate, announce, t, className }: FlowOutcomeProps) {
  const typed = useTyped(refusal, outcome === "refused", animate);
  return (
    <div className={cn("grid text-[13px] leading-snug", className)}>
      <div aria-hidden className={cn("invisible", CELL)}>
        <Hint text={t.hint} />
      </div>
      <div aria-hidden className={cn("invisible", CELL)}>
        <Paid text={t.outcome.paid} />
      </div>
      <div aria-hidden className={cn("invisible", CELL)}>
        <Refused refusal={refusal} typed={refusal.length} sentence={t.outcome.refused} />
      </div>
      <div aria-live={announce ? "polite" : "off"} aria-atomic className={CELL}>
        {outcome === null && <Hint text={t.hint} />}
        {outcome === "paid" && <Paid text={t.outcome.paid} />}
        {outcome === "refused" && <Refused refusal={refusal} typed={typed} sentence={t.outcome.refused} />}
      </div>
    </div>
  );
}

function Hint({ text }: { text: string }) {
  return <p className="text-stage-muted">{text}</p>;
}

function Paid({ text }: { text: string }) {
  return (
    <p className="flex gap-2 text-stage-foreground">
      <span aria-hidden className="font-mono text-primary">
        ✓
      </span>
      <span>{text}</span>
    </p>
  );
}

/** The refusal line, `typed` characters of it showing (the rest keeps its place), and the sentence under it. */
function Refused({ refusal, typed, sentence }: { refusal: string; typed: number; sentence: string }) {
  return (
    <div>
      <p lang="en" className="font-mono text-[12px] leading-relaxed text-warning">
        <span className="sr-only">{refusal}</span>
        <span aria-hidden>
          {refusal.slice(0, typed)}
          <span className="invisible">{refusal.slice(typed)}</span>
        </span>
      </p>
      <p className="mt-1 text-stage-muted">{sentence}</p>
    </div>
  );
}

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** How many characters of `text` show: all of it, or counting up from 0 when it appears while `animate`. */
function useTyped(text: string, visible: boolean, animate: boolean): number {
  const [count, setCount] = React.useState(text.length);
  const animateRef = React.useRef(animate);
  animateRef.current = animate;
  // Before paint, so a line that is about to be typed never flashes whole.
  useIsoLayoutEffect(() => {
    if (!visible || !animateRef.current) {
      setCount(text.length);
      return;
    }
    setCount(0);
    return tween({
      from: 0,
      to: text.length,
      duration: (text.length / TYPE_CPS) * 1000,
      ease: (p) => p,
      onUpdate: (value) => setCount(Math.round(value)),
    });
  }, [text, visible]);
  return count;
}
