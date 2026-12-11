"use client";

import * as React from "react";
import type { FlowScenario } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";

export interface FlowOutcomeProps {
  outcome: FlowScenario | null;
  /** Announce outcomes (the visitor started the run); auto-played runs stay quiet for screen readers. */
  announce: boolean;
  t: FlowDictionary;
  className?: string;
}

const CELL = "[grid-area:1/1]";

/**
 * The line under the canvas: a hint while a run plays, then its outcome in one plain sentence (lime ✓ paid, amber
 * ✗ blocked). Every state also sits invisibly in the same grid cell, so the box is as tall as the tallest one at
 * any width and nothing under the stage moves when the runs alternate.
 */
export function FlowOutcome({ outcome, announce, t, className }: FlowOutcomeProps) {
  return (
    <div className={cn("grid text-[13px] leading-snug sm:text-sm", className)}>
      {STATES.map((state) => (
        <div key={state ?? "hint"} aria-hidden className={cn("invisible", CELL)}>
          <Line state={state} t={t} />
        </div>
      ))}
      <div aria-live={announce ? "polite" : "off"} aria-atomic className={CELL}>
        <Line state={outcome} t={t} />
      </div>
    </div>
  );
}

const STATES = [null, "paid", "refused"] as const;

const MARK = { paid: { text: "✓", className: "text-primary" }, refused: { text: "✗", className: "text-warning" } };

/** The hint (no outcome yet) or an outcome with its mark. */
function Line({ state, t }: { state: FlowScenario | null; t: FlowDictionary }) {
  if (!state) return <p className="text-stage-muted">{t.hint}</p>;
  const mark = MARK[state];
  return (
    <p className="flex gap-2 text-stage-foreground">
      <span aria-hidden className={cn("font-mono", mark.className)}>
        {mark.text}
      </span>
      <span>{t.outcome[state]}</span>
    </p>
  );
}
