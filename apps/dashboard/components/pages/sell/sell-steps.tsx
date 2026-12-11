"use client";

import * as React from "react";
import { Plug, Tag, Wallet, type LucideIcon } from "lucide-react";
import { format } from "@/lib/i18n/format";
import type { SellStepView } from "@/lib/sell-page";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./code-block";

/** Wrap, Price, Get paid. */
const ICONS: readonly LucideIcon[] = [Plug, Tag, Wallet];

/**
 * The old step rail (components/landing/steps.tsx on main): lime circles on a progress line, and the active
 * step's detail with the XL icon tile. Every step's detail is in the HTML (the inactive ones `hidden`), so the
 * text is there before JavaScript runs. Below `sm` the rail is a vertical list.
 */
export function SellSteps({ steps, railLabel, stepOf }: { steps: readonly SellStepView[]; railLabel: string; stepOf: string }) {
  const [active, setActive] = React.useState(0);
  const id = React.useId();

  return (
    <div>
      <div role="group" aria-label={railLabel} className="relative flex flex-col gap-2 sm:flex-row sm:gap-0">
        <div aria-hidden className="absolute left-0 right-0 top-1/2 hidden h-px -translate-y-1/2 bg-border sm:block" />
        <div
          aria-hidden
          className="absolute left-0 top-1/2 hidden h-px -translate-y-1/2 bg-primary transition-all duration-500 sm:block"
          style={{ width: `${(active / Math.max(steps.length - 1, 1)) * 100}%` }}
        />
        {steps.map((step, i) => {
          const Icon = ICONS[i % ICONS.length]!;
          const cur = i === active;
          const done = i < active;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={cur}
              aria-controls={`${id}-step-${i}`}
              className="group relative z-10 flex flex-1 items-center gap-3 rounded-lg py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:items-center sm:gap-3 sm:bg-background sm:px-2"
            >
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300",
                  cur
                    ? "scale-110 border-primary bg-primary text-primary-foreground shadow-[0_0_24px_-4px_hsl(var(--primary)/0.6)]"
                    : done
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground",
                )}
              >
                <Icon aria-hidden className="h-5 w-5" />
              </span>
              <span className={cn("text-sm font-medium transition-colors", cur ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
                {step.title}
              </span>
            </button>
          );
        })}
      </div>

      {steps.map((step, i) => {
        const Icon = ICONS[i % ICONS.length]!;
        return (
          <div
            key={i}
            id={`${id}-step-${i}`}
            hidden={i !== active}
            className={cn(
              "mt-12 animate-fade-in grid-cols-1 items-center gap-8",
              // The display class, not only the attribute: Tailwind's `grid` would override [hidden].
              i === active ? "grid" : "hidden",
              step.code && "lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]",
            )}
          >
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
                <Icon aria-hidden className="h-9 w-9" />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  {format(stepOf, { n: i + 1, total: steps.length })}
                </p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-3 max-w-xl text-pretty leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            </div>
            {step.code && <CodeBlock title={step.code.caption} code={step.code.text} tone={step.code.tone} copyLabel={step.code.copyLabel} />}
          </div>
        );
      })}
    </div>
  );
}
