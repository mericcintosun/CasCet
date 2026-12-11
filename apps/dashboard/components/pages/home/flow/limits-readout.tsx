"use client";

import * as React from "react";
import type { FlowExample } from "@/lib/flow/example";
import { pct, type FlowLayout } from "@/lib/flow/geometry";
import { readoutValue } from "@/lib/flow/readout";
import { FLOW_LIMITS, type FlowScenario, type RingState } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import type { Lang } from "@/lib/i18n/config";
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
  example: FlowExample;
  scenario: FlowScenario;
  t: FlowDictionary;
  lang: Lang;
}

/**
 * The bridge's instrument: one row per limit ring, with the limit and, once the ring has checked the price, the
 * comparison the bridge made and its mark (✓ passed, ✗ refused, – never checked). The marks are spelled out for
 * screen readers. Wide drawing: a block under the rings; tall drawing: each row beside its ring.
 */
export function LimitsReadout({ layout, rings, example, scenario, t, lang }: LimitsReadoutProps) {
  const { rows, align, width } = layout.readout;
  return (
    <ul className="pointer-events-none absolute inset-0">
      {FLOW_LIMITS.map((limit, i) => {
        const state = rings[i] ?? "idle";
        const value = readoutValue(limit, state, { example, scenario, lang, listed: t.listed });
        const mark = MARK[state];
        return (
          <li
            key={limit}
            className={cn(
              "absolute flex -translate-y-1/2 items-center gap-2 text-[12px] leading-none transition-opacity duration-base",
              align === "center" && "-translate-x-1/2",
              state === "idle" && "opacity-40",
            )}
            style={{ ...pct(layout, rows[i]!), width: `max(${((width / layout.width) * 100).toFixed(2)}%, 11.5rem)` }}
          >
            <span className={cn("transition-colors duration-base", state === "fail" ? "text-warning" : "text-stage-muted")}>{t.limits[limit]}</span>
            <span className={cn("ml-auto tabular-nums text-stage-foreground", limit !== "payTo" && "font-mono")}>{value}</span>
            <span aria-hidden className={cn("w-3 text-center font-mono transition-colors duration-base", mark.className)}>
              {mark.text}
            </span>
            <span className="sr-only">{t.check[SR[state]]}</span>
          </li>
        );
      })}
    </ul>
  );
}
