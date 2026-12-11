"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import type { ConnectStepId, StepState } from "@/lib/connect-form";
import type { ConnectText } from "@/lib/connect-text";
import type { StepSummary } from "@/lib/connect-step-summary";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { STEP_PANEL_ID } from "./step-panel";

export interface StepNavItem {
  id: ConnectStepId;
  label: string;
  state: StepState;
  summary: StepSummary;
}

export interface StepNavProps {
  items: readonly StepNavItem[];
  active: ConnectStepId;
  onSelect: (step: ConnectStepId) => void;
  /** The step under the pointer or keyboard focus (null when none): the setup marks its lines. */
  onPeek: (step: ConnectStepId | null) => void;
  t: ConnectText;
  className?: string;
}

/**
 * The five steps, free to visit in any order: five columns below lg, a list from lg. Each step shows its state
 * (ready, read the note, converting, needs input) and, from lg, what it holds. The open step has
 * aria-current="step" and a lime bar; pointing at a step marks its lines in the setup.
 */
export function StepNav({ items, active, onSelect, onPeek, t, className }: StepNavProps) {
  return (
    <nav aria-label={t.steps.navLabel} className={cn("min-w-0", className)}>
      <ol className="grid grid-cols-5 gap-1 p-1.5 lg:flex lg:flex-col lg:p-2" onPointerLeave={() => onPeek(null)}>
        {items.map((item) => {
          const current = item.id === active;
          return (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                aria-controls={STEP_PANEL_ID}
                onClick={() => onSelect(item.id)}
                onPointerEnter={() => onPeek(item.id)}
                onFocus={() => onPeek(item.id)}
                onBlur={() => onPeek(null)}
                className={cn(
                  "group relative flex h-full w-full flex-col items-center gap-1.5 rounded-lg px-0.5 pb-2.5 pt-2 text-center transition-colors duration-micro lg:flex-row lg:items-start lg:gap-3 lg:py-2.5 lg:pl-3 lg:pr-2.5 lg:text-left",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                  current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <AnimatePresence initial={false}>
                  {current && (
                    <m.span
                      key="bar"
                      aria-hidden
                      initial={{ opacity: 0, scale: 0.3 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.3 }}
                      transition={SPRING.snappy}
                      className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary lg:inset-x-auto lg:bottom-2.5 lg:left-0 lg:top-2.5 lg:h-auto lg:w-0.5"
                    />
                  )}
                </AnimatePresence>
                <StateMark state={item.state} />
                <span className="min-w-0 max-w-full">
                  <span className="block break-words text-[11px] font-medium leading-tight sm:text-xs lg:text-sm lg:leading-5">{item.label}</span>
                  <span
                    lang={item.summary.program ? "en" : undefined}
                    className={cn(
                      "mt-0.5 hidden text-xs leading-4 text-muted-foreground lg:line-clamp-2",
                      item.summary.program ? "break-all font-mono text-[11px]" : "text-pretty",
                    )}
                  >
                    {item.summary.text}
                  </span>
                  <span className="sr-only">, {t.steps.states[item.state]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The state of a step as a small mark: a check, a triangle, a spinner, or an open ring while input is missing. */
function StateMark({ state }: { state: StepState }) {
  return (
    <span aria-hidden className="relative mt-0.5 grid h-4 w-4 shrink-0 place-items-center">
      <AnimatePresence initial={false} mode="popLayout">
        <m.span
          key={state}
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.4 }}
          transition={SPRING.snappy}
          className="absolute inset-0 grid place-items-center"
        >
          {state === "ready" && (
            <span className="grid h-4 w-4 place-items-center rounded-full bg-primary/15 text-primary">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
          {state === "warning" && <TriangleAlert className="h-4 w-4 text-warning" />}
          {state === "pending" && <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />}
          {state === "missing" && <span className="h-3.5 w-3.5 rounded-full border-[1.5px] border-dashed border-current text-warning" />}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
