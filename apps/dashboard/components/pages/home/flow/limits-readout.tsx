"use client";

import * as React from "react";
import { pct, type FlowLayout } from "@/lib/flow/geometry";
import { FLOW_LIMITS, type RingState } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";

const MARK: Record<RingState, { text: string; className: string }> = {
  idle: { text: "·", className: "text-stage-muted" },
  armed: { text: "·", className: "text-stage-muted" },
  pass: { text: "✓", className: "text-primary" },
  fail: { text: "✗", className: "text-warning" },
  skip: { text: "–", className: "text-stage-muted" },
};

const SR: Record<RingState, keyof FlowDictionary["check"]> = {
  idle: "waiting",
  armed: "waiting",
  pass: "pass",
  fail: "fail",
  skip: "skip",
};

export interface LimitsReadoutProps {
  layout: FlowLayout;
  rings: readonly RingState[];
  t: FlowDictionary;
}

/**
 * CasCet's checklist: one row per limit ring, with the limit's plain name and, once the ring has checked the
 * price, its mark (✓ OK, ✗ blocked, – never checked). The marks are spelled out for screen readers. Wide drawing:
 * a block under the rings; tall drawing: each row beside its ring.
 */
export function LimitsReadout({ layout, rings, t }: LimitsReadoutProps) {
  const { rows, align, width } = layout.readout;
  return (
    <ul className="pointer-events-none absolute inset-0">
      {FLOW_LIMITS.map((limit, i) => {
        const state = rings[i] ?? "idle";
        const mark = MARK[state];
        return (
          <li
            key={limit}
            className={cn(
              "absolute flex -translate-y-1/2 items-center gap-2 leading-none transition-opacity duration-base",
              // The wide drawing scales with the diagram: a size smaller where its rows sit closest (a 34rem diagram).
              layout.orientation === "wide" ? "text-[length:clamp(12px,2cqw,13px)]" : "text-[13px]",
              align === "center" && "-translate-x-1/2",
              state === "idle" && "opacity-40",
            )}
            style={{ ...pct(layout, rows[i]!), width: `max(${((width / layout.width) * 100).toFixed(2)}%, 11rem)` }}
          >
            <span className={cn("transition-colors duration-base", state === "fail" ? "text-warning" : state === "pass" ? "text-stage-foreground" : "text-stage-muted")}>{t.limits[limit]}</span>
            <span aria-hidden className={cn("ml-auto w-3 text-center font-mono transition-colors duration-base", mark.className)}>
              {mark.text}
            </span>
            <span className="sr-only">{t.check[SR[state]]}</span>
          </li>
        );
      })}
    </ul>
  );
}
