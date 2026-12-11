"use client";

import * as React from "react";
import * as m from "motion/react-m";
import type { FlowLayout } from "@/lib/flow/geometry";
import type { RingState } from "@/lib/flow/timeline";
import { DURATION, EASE, SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

const TONE: Record<RingState, string> = {
  idle: "text-stage-border",
  armed: "text-stage-muted opacity-60",
  pass: "text-primary",
  fail: "text-warning",
  skip: "text-stage-muted opacity-30",
};

/**
 * The bridge's four limits as rings standing across the lane, so every pulse passes through them (SVG, inside the
 * drawing's <svg>). A checked ring turns lime and sends out a ripple; the refusing ring turns amber and jolts
 * back with the snap-back spring. Reduced motion keeps the colours and drops the ripple and the jolt.
 */
export function LimitRings({ layout, rings, run, reduce }: { layout: FlowLayout; rings: readonly RingState[]; run: number; reduce: boolean }) {
  return (
    <g>
      {layout.rings.map((at, i) => (
        <Ring key={i} cx={at.x} cy={at.y} {...layout.ringRadii} axis={layout.laneAxis} state={rings[i] ?? "idle"} run={run} reduce={reduce} />
      ))}
    </g>
  );
}

interface RingProps {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  axis: "x" | "y";
  state: RingState;
  run: number;
  reduce: boolean;
}

function Ring({ cx, cy, rx, ry, axis, state, run, reduce }: RingProps) {
  const checked = state === "pass" || state === "fail";
  const jolt = state === "fail" && !reduce;
  // The ripple grows more along the lane than across it.
  const grow = axis === "x" ? { rx: rx * 2.4, ry: ry * 1.4 } : { rx: rx * 1.4, ry: ry * 2.4 };
  return (
    <g className={cn("transition-[color,opacity] duration-base ease-out-expo", TONE[state])}>
      {/* A refusal pushes the ring forward and it snaps back (one overshoot). Keyed so each refusal plays once. */}
      <m.g key={jolt ? `fail-${run}` : "still"} initial={jolt ? { [axis]: 8 } : false} animate={{ [axis]: 0 }} transition={SPRING.snapBack}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="currentColor" strokeWidth={checked ? 2 : 1.5} />
      </m.g>
      {checked && !reduce && (
        <m.ellipse
          key={`ripple-${state}-${run}`}
          cx={cx}
          cy={cy}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          initial={{ rx, ry, opacity: 0.9 }}
          animate={{ ...grow, opacity: 0 }}
          transition={{ duration: DURATION.long, ease: EASE.out }}
        />
      )}
    </g>
  );
}
