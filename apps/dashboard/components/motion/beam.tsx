"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { useInView } from "motion/react";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { cn } from "@/lib/utils";

/** signal = a payment on its way or paid (lime), refuse = a refused payment (amber), settle = settlement on Casper (teal). */
export type BeamTone = "signal" | "refuse" | "settle";

const TONE: Record<BeamTone, string> = {
  signal: "text-primary",
  refuse: "text-warning",
  settle: "text-flow",
};

export interface BeamProps {
  /** The SVG path the pulse follows, in the parent <svg>'s viewBox units. */
  d: string;
  /**
   * loop: travels start → end again and again (only while on screen). once: one pass, then onDone.
   * refuse: travels to `stopAt`, holds, and snaps back to the start, then onDone.
   */
  mode?: "loop" | "once" | "refuse";
  /** false renders nothing (a paused or idle beam). Default true. */
  active?: boolean;
  tone?: BeamTone;
  /** Seconds for one pass (refuse: for the whole trip there and back). */
  duration?: number;
  delay?: number;
  /** Seconds between two loops. */
  repeatDelay?: number;
  /** Visible length of the pulse, as a share of the path (0..1). */
  segment?: number;
  /** refuse: where on the path (0..1) the pulse is stopped. */
  stopAt?: number;
  strokeWidth?: number;
  /** Change it to replay the animation from the start (a Replay button). */
  runKey?: string | number;
  onDone?: () => void;
  className?: string;
}

/**
 * A pulse of light travelling along an SVG path: a payment moving between two nodes of a diagram. Put it inside
 * an <svg> with a BeamTrack on the same `d` under it. Only the stroke dash animates (cheap, no layout).
 * Reduced motion shows the end state instead: the whole path lit (loop, once) or lit up to `stopAt` (refuse).
 *
 *   <svg viewBox="0 0 400 120"><BeamTrack d={D} /><Beam d={D} mode="refuse" stopAt={0.6} tone="refuse" /></svg>
 */
export function Beam({
  d,
  mode = "loop",
  active = true,
  tone = "signal",
  duration = DURATION.travel,
  delay = 0,
  repeatDelay = 0.8,
  segment = 0.16,
  stopAt = 0.6,
  strokeWidth = 2,
  runKey,
  onDone,
  className,
}: BeamProps) {
  const ref = React.useRef<SVGPathElement>(null);
  const reduce = useReducedMotionAfterMount();
  const inView = useInView(ref, { margin: "120px" });
  const shared = {
    d,
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    className: cn(TONE[tone], "[filter:drop-shadow(0_0_5px_currentColor)]", className),
  };

  if (!active) return <path ref={ref} d={d} fill="none" stroke="none" />;

  if (reduce) {
    // The end state, still: a lit path (paid) or a path lit up to where it was stopped (refused).
    return <m.path ref={ref} {...shared} initial={false} animate={{ pathLength: mode === "refuse" ? stopAt : 1, pathOffset: 0, opacity: 0.9 }} transition={{ duration: 0 }} />;
  }

  // The pulse rests off the path (before its start, after its end) and is faded out there: a zero-length dash
  // would still draw its round cap as a dot.
  const start = -segment;
  if (mode === "refuse") {
    const stop = Math.max(stopAt - segment, start);
    return (
      <m.path
        key={runKey}
        ref={ref}
        {...shared}
        initial={{ pathLength: segment, pathSpacing: 1, pathOffset: start, opacity: 0 }}
        animate={{ pathOffset: [start, stop, stop, start], opacity: [0, 1, 1, 1, 0] }}
        transition={{
          duration,
          delay,
          times: [0, 0.55, 0.68, 1],
          ease: [EASE.inOut, "linear", EASE.out],
          opacity: { duration, delay, times: [0, 0.06, 0.68, 0.9, 1], ease: "linear" },
        }}
        onAnimationComplete={onDone}
      />
    );
  }

  const looping = mode === "loop";
  const repeat = looping && inView ? Infinity : 0;
  return (
    <m.path
      key={runKey}
      ref={ref}
      {...shared}
      initial={{ pathLength: segment, pathSpacing: 1, pathOffset: start, opacity: 0 }}
      animate={looping && !inView ? { pathOffset: start, opacity: 0 } : { pathOffset: [start, 1], opacity: [0, 1, 1, 0] }}
      transition={{
        duration,
        delay,
        ease: EASE.inOut,
        repeat,
        repeatDelay,
        opacity: { duration, delay, times: [0, 0.08, 0.92, 1], ease: "linear", repeat, repeatDelay },
      }}
      onAnimationComplete={looping ? undefined : onDone}
    />
  );
}

/** The quiet line a Beam travels on (a hairline in the border color, or dashed for a pending hop). */
export function BeamTrack({ d, dashed = false, className }: { d: string; dashed?: boolean; className?: string }) {
  return (
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeDasharray={dashed ? "3 5" : undefined}
      vectorEffect="non-scaling-stroke"
      className={cn("text-border", className)}
    />
  );
}
