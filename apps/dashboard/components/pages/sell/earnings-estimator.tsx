"use client";

import * as React from "react";
import { NumberTicker, formatTickerNumber } from "@/components/motion/number-ticker";
import { Spotlight } from "@/components/motion/spotlight";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Lang } from "@/lib/i18n/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import {
  CALL_POSITIONS,
  DAYS_PER_MONTH,
  ESTIMATOR_DEFAULTS,
  MAX_CALLS_PER_DAY,
  PRICE_STOPS,
  callsAtPosition,
  estimate,
  nearestStop,
  parseCallsPerDay,
  positionOfCalls,
  usdDigits,
} from "@/lib/sell-estimator";
import { cn } from "@/lib/utils";

export interface EarningsEstimatorProps {
  /** sell.estimator */
  t: SellDictionary["estimator"];
  /** The public test gateway's dollar prices (quick picks), or null when they could not be read. */
  livePrices: readonly number[] | null;
  /** common.facts.feeLine, under the caption. */
  feeLine: string;
  lang: Lang;
  className?: string;
}

/** How long the result waits before it is read out, so dragging a slider is not announced at every step. */
const ANNOUNCE_DELAY_MS = 600;

/**
 * "What could one tool earn?": price per call (a slider over PRICE_STOPS, or a live price of the public test
 * gateway) × calls a day (a log-scale slider, or a typed number) × 30 days, counted up with a NumberTicker. The
 * caption says it is an estimate and that testnet tokens have no value. All math is lib/sell-estimator.ts.
 */
export function EarningsEstimator({ t, livePrices, feeLine, lang, className }: EarningsEstimatorProps) {
  const id = React.useId();
  const [price, setPrice] = React.useState<number>(ESTIMATOR_DEFAULTS.priceUsd);
  const [calls, setCalls] = React.useState<number>(ESTIMATOR_DEFAULTS.callsPerDay);
  const integer = React.useMemo(() => new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }), [lang]);
  // The field's own text: it may hold a half-typed number; `calls` keeps the last valid one.
  const [typed, setTyped] = React.useState(() => integer.format(ESTIMATOR_DEFAULTS.callsPerDay));
  const invalid = typed.trim() !== "" && parseCallsPerDay(typed) === null;

  const usd = (value: number, digits = usdDigits(value)) => formatTickerNumber(value, { locale: lang, decimals: digits, prefix: "$" });
  const { perMonth } = estimate(price, calls);
  const monthDigits = usdDigits(perMonth);
  const formula = format(t.formula, { calls: integer.format(calls), price: usd(price), days: DAYS_PER_MONTH });

  // Screen readers hear the result once the visitor stops moving a control.
  const [announced, setAnnounced] = React.useState("");
  const result = `${t.perMonth}: ${usd(perMonth, monthDigits)}. ${formula}`;
  const firstResult = React.useRef(result);
  React.useEffect(() => {
    if (result === firstResult.current) return;
    const timer = window.setTimeout(() => setAnnounced(result), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [result]);

  const setCallsFrom = (value: number) => {
    setCalls(value);
    setTyped(integer.format(value));
  };

  const onTyped = (text: string) => {
    setTyped(text);
    const value = parseCallsPerDay(text);
    if (value !== null) setCalls(value);
  };

  const titleId = `${id}-title`;
  const errorId = `${id}-calls-error`;

  return (
    <Spotlight
      role="group"
      aria-labelledby={titleId}
      className={cn(
        "rounded-2xl border border-border bg-card/95 p-5 shadow-[0_24px_60px_-28px_rgb(0_0_0/0.55)] backdrop-blur-md sm:p-6",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-pretty text-base font-semibold tracking-tight">
          {t.title}
        </h2>
        <Badge variant="secondary" className="shrink-0 font-mono text-[11px]">
          {t.badge}
        </Badge>
      </div>

      {/* Price per call */}
      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-muted-foreground">{t.price}</span>
          <span className="font-mono text-sm tabular-nums text-foreground">{usd(price)}</span>
        </div>
        <Slider
          className="mt-3"
          min={0}
          max={PRICE_STOPS.length - 1}
          step={1}
          value={[nearestStop(PRICE_STOPS, price)]}
          onValueChange={([index]) => setPrice(PRICE_STOPS[index ?? 0] ?? ESTIMATOR_DEFAULTS.priceUsd)}
          thumbLabel={t.price}
          valueText={usd(price)}
        />
        {livePrices && livePrices.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span id={`${id}-live`} className="text-xs text-muted-foreground">
              {t.live}
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-labelledby={`${id}-live`}
              value={livePrices.includes(price) ? String(price) : ""}
              onValueChange={(value) => value && setPrice(Number(value))}
            >
              {livePrices.map((p) => (
                <ToggleGroupItem key={p} value={String(p)} className="font-mono tabular-nums">
                  {usd(p)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        )}
      </div>

      {/* Calls a day */}
      <div className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${id}-calls-input`} className="text-sm text-muted-foreground">
            {t.calls}
          </label>
          <Input
            id={`${id}-calls-input`}
            value={typed}
            onChange={(event) => onTyped(event.target.value)}
            onBlur={() => setTyped(integer.format(calls))}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            aria-label={t.callsInput}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            className="h-8 w-28 text-right font-mono tabular-nums"
          />
        </div>
        <Slider
          className="mt-3"
          min={0}
          max={CALL_POSITIONS}
          step={1}
          value={[positionOfCalls(calls)]}
          onValueChange={([position]) => setCallsFrom(callsAtPosition(position ?? 0))}
          thumbLabel={t.calls}
          valueText={integer.format(calls)}
        />
        {invalid && (
          <p id={errorId} className="mt-2 text-xs text-destructive">
            {format(t.callsInvalid, { max: integer.format(MAX_CALLS_PER_DAY) })}
          </p>
        )}
      </div>

      {/* The result */}
      <div className="mt-6 border-t border-border pt-5">
        <p className="text-sm text-muted-foreground">{t.perMonth}</p>
        <p className="mt-1.5 text-[2.75rem] font-semibold leading-none tracking-[-0.04em] text-foreground">
          <NumberTicker value={perMonth} format={(n) => usd(n, monthDigits)} duration={600} />
        </p>
        <p className="mt-3 font-mono text-xs tabular-nums text-muted-foreground">{formula}</p>
        <p aria-live="polite" className="sr-only">
          {announced}
        </p>
      </div>

      <p className="mt-5 text-pretty text-xs leading-relaxed text-muted-foreground">
        {t.caption} {feeLine}
      </p>
    </Spotlight>
  );
}
