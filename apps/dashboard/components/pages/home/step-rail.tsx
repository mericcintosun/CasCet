"use client";

import * as React from "react";
import { Plug, ShieldCheck, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The icons of the three steps, in order (set the limits, the agent finds a paid tool, CasCet checks). */
const ICONS: readonly LucideIcon[] = [SlidersHorizontal, Plug, ShieldCheck];

export interface RailStep {
  /** Who acts in this step ("You", "Your agent", "CasCet"), in the old command-chip slot. */
  tag: string;
  title: string;
  body: string;
}

/**
 * The old clickable step rail (components/landing/steps.tsx on main), with the strings as props and the
 * accessibility fixes: real buttons with aria-pressed, and the rail named for screen readers.
 */
export function StepRail({ steps, label }: { steps: readonly RailStep[]; label: string }) {
  const [active, setActive] = React.useState(0);
  const step = steps[active]!;
  const Icon = ICONS[active] ?? SlidersHorizontal;

  return (
    <div>
      <div role="group" aria-label={label} className="relative flex flex-col gap-2 sm:flex-row sm:gap-0">
        <div aria-hidden className="absolute left-0 right-0 top-1/2 hidden h-px -translate-y-1/2 bg-border sm:block" />
        <div
          aria-hidden
          className="absolute left-0 top-1/2 hidden h-px -translate-y-1/2 bg-primary transition-all duration-500 sm:block"
          style={{ width: `${(active / Math.max(steps.length - 1, 1)) * 100}%` }}
        />
        {steps.map((s, i) => {
          const StepIcon = ICONS[i] ?? SlidersHorizontal;
          const on = i <= active;
          const cur = i === active;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={cur}
              onClick={() => setActive(i)}
              className="group relative z-10 flex flex-1 items-center gap-3 rounded-md bg-background/0 py-1 text-left sm:flex-col sm:items-center sm:gap-3 sm:bg-background sm:px-2"
            >
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300",
                  cur
                    ? "scale-110 border-primary bg-primary text-primary-foreground shadow-[0_0_24px_-4px_hsl(var(--primary)/0.6)]"
                    : on
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground",
                )}
              >
                <StepIcon aria-hidden className="h-5 w-5" />
              </span>
              <span
                className={cn(
                  "text-sm font-medium transition-colors sm:text-center",
                  cur ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
                )}
              >
                {s.title}
              </span>
            </button>
          );
        })}
      </div>

      <div key={active} aria-live="polite" className="mt-12 grid animate-fade-in grid-cols-1 items-center gap-8 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
          <Icon aria-hidden className="h-9 w-9" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-2xl font-semibold tracking-tight">{step.title}</h3>
            <code className="rounded bg-secondary px-2 py-0.5 font-mono text-xs text-primary">{step.tag}</code>
          </div>
          <p className="mt-3 max-w-xl text-pretty leading-relaxed text-muted-foreground">{step.body}</p>
        </div>
      </div>
    </div>
  );
}
