"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, X } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Slider } from "@/components/ui/slider";
import { rawToTokens } from "@/lib/connect-config";
import { localNumber, type ConnectText } from "@/lib/connect-text";
import { format } from "@/lib/i18n/format";
import { rulerEnd, rulerStep, stepValueText, type LimitCoverage } from "@/lib/limit-coverage";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export interface PriceRulerProps {
  coverage: LimitCoverage;
  /** The per-call field's text: the slider follows it, and writes it. */
  perCall: string;
  onPerCall: (value: string) => void;
  /** The session limit in raw units, for the "pays for N calls" line. */
  sessionRaw: string | null;
  t: ConnectText;
}

/**
 * The per-call limit drawn against the listed gateway's live prices: a slider over a scale with a tick at every
 * price, lime while a call to that tool would pass the limit and amber once it would be refused, and the tools
 * listed with their state. Dragging the slider writes the per-call field; typing in the field moves the slider.
 * The session line says how many paid calls the session limit covers at those prices.
 */
export function PriceRuler({ coverage, perCall, onPerCall, sessionRaw, t }: PriceRulerProps) {
  const { lang } = useI18n();
  const r = t.limits.ruler;
  const { symbol, decimals } = coverage;
  const end = rulerEnd(Number(rawToTokens(coverage.maxRaw, decimals)));
  const step = rulerStep(end);
  const typed = Number(perCall);
  const value = Number.isFinite(typed) && typed > 0 ? Math.min(Math.max(typed, step), end) : step;
  const at = (tokens: number) => ((Math.min(Math.max(tokens, step), end) - step) / (end - step)) * 100;
  const amount = (tokens: string) => `${localNumber(tokens, lang)} ${symbol}`;

  // One tick per distinct price ("11.7 ×2" when two tools cost the same).
  const ticks = coverage.tools.reduce<Array<{ tokens: string; count: number; pass: boolean }>>((all, tool) => {
    const last = all[all.length - 1];
    if (last && last.tokens === tool.tokens) last.count += 1;
    else all.push({ tokens: tool.tokens, count: 1, pass: tool.pass });
    return all;
  }, []);

  const calls = coverage.sessionCalls;
  const session = sessionRaw ? amount(rawToTokens(sessionRaw, decimals)) : null;
  let sessionLine: string | null = null;
  if (session && calls) {
    if (calls.atLowest === 0) sessionLine = format(r.sessionNone, { session });
    else if (calls.atHighest !== calls.atLowest) sessionLine = format(r.sessionRange, { session, low: calls.atHighest, high: calls.atLowest });
    else if (calls.atLowest === 1) sessionLine = format(r.sessionOne, { session });
    else sessionLine = format(r.sessionCalls, { session, count: calls.atLowest });
  }

  return (
    <figure aria-labelledby="price-ruler-title" className="rounded-xl border border-border bg-muted/30 p-4 sm:p-5">
      <figcaption id="price-ruler-title" className="text-sm font-medium">
        {r.title}
      </figcaption>

      <div className="relative mt-4 pt-7">
        {/* Ticks sit 8px in from both ends: the slider keeps its 16px thumb inside the track the same way. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-2 top-0 h-9">
          {ticks.map((tick) => (
            <span
              key={tick.tokens}
              className="absolute top-0 flex -translate-x-1/2 flex-col items-center transition-colors duration-short"
              style={{ left: `${at(Number(tick.tokens))}%` }}
            >
              <span className={cn("whitespace-nowrap font-mono text-[10px] leading-none tabular-nums", tick.pass ? "text-primary" : "text-warning")}>
                {localNumber(tick.tokens, lang)}
                {tick.count > 1 ? ` ×${tick.count}` : ""}
              </span>
              <span className={cn("mt-1 h-6 w-px", tick.pass ? "bg-primary" : "bg-warning")} />
            </span>
          ))}
        </div>
        <Slider
          min={step}
          max={end}
          step={step}
          value={[value]}
          onValueChange={([v]) => v !== undefined && onPerCall(stepValueText(v, step))}
          thumbLabel={format(r.sliderLabel, { unit: symbol })}
          valueText={amount(stepValueText(value, step))}
          className="h-4"
        />
      </div>
      <div aria-hidden className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>{localNumber(stepValueText(step, step), lang)}</span>
        <span>{amount(stepValueText(end, step))}</span>
      </div>

      <ul aria-label={r.toolsLabel} className="mt-4 divide-y divide-border/70 border-t border-border/70">
        {coverage.tools.map((tool) => (
          <li key={tool.toolId} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <code lang="en" className="block break-all font-mono text-xs text-foreground">
                {tool.toolId}
              </code>
              <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-muted-foreground">{amount(tool.tokens)}</span>
            </span>
            <PassState pass={tool.pass} t={t} />
          </li>
        ))}
      </ul>
      {sessionLine && <p className="mt-3 text-pretty text-xs leading-relaxed text-muted-foreground">{sessionLine}</p>}
    </figure>
  );
}

/** "passes" (lime check) or "refused" (amber cross); the icon swaps with a snappy spring when the limit crosses a price. */
function PassState({ pass, t }: { pass: boolean; t: ConnectText }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-end gap-1.5 text-xs font-medium", pass ? "text-primary" : "text-warning")}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={pass ? "pass" : "refused"}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={SPRING.snappy}
          className="inline-flex"
        >
          {pass ? <Check aria-hidden className="h-3.5 w-3.5" /> : <X aria-hidden className="h-3.5 w-3.5" />}
        </m.span>
      </AnimatePresence>
      {pass ? t.limits.ruler.passes : t.limits.ruler.refused}
    </span>
  );
}
