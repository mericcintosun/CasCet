"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import type { Lang } from "@/lib/i18n/config";
import { readTypedAmount, showAmount, sliderAmount } from "@/lib/playground/amounts";
import { cn } from "@/lib/utils";

export interface AmountFieldProps {
  /** The budget in whole tokens ("12"); always a usable budget. */
  value: string;
  onValue: (whole: string) => void;
  /** Told when the typed text stops or starts being a budget (the row shows the error in its note). */
  onInvalid: (invalid: boolean) => void;
  range: { min: number; max: number; step: number };
  /** Sample prices drawn under the slider: lime when the budget lets them through, muted when it does not. */
  ticks?: readonly number[];
  disabled: boolean;
  lang: Lang;
  /** "tokens", after the field. */
  unit: string;
  /** The slider thumb's name (the limit's title). */
  thumbLabel: string;
  /** The field's name ("How much per call, in tokens"). */
  fieldLabel: string;
  /** The id of the row's note, which explains the limit or shows the error. */
  describedBy: string;
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

/**
 * A budget set two ways: a slider for quick moves on the range's steps, and a field for an exact amount in the
 * page's language ("5,85" on the Turkish page). The field keeps what is being typed; a usable amount applies at
 * once, anything else is flagged and the last good budget stays in force until the field loses focus.
 */
export function AmountField({
  value,
  onValue,
  onInvalid,
  range,
  ticks,
  disabled,
  lang,
  unit,
  thumbLabel,
  fieldLabel,
  describedBy,
}: AmountFieldProps) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const invalid = draft !== null && readTypedAmount(draft) === null;

  React.useEffect(() => onInvalid(invalid), [invalid, onInvalid]);
  React.useEffect(() => {
    if (disabled) setDraft(null);
  }, [disabled]);

  const amount = Number(value);
  const span = range.max - range.min;
  return (
    <div className="flex items-center gap-4">
      <div className={cn("relative flex-1", ticks && "pb-2.5")}>
        <Slider
          value={[clamp(amount, range.min, range.max)]}
          min={range.min}
          max={range.max}
          step={range.step}
          disabled={disabled}
          onValueChange={([position]) => {
            if (position === undefined) return;
            setDraft(null);
            onValue(sliderAmount(position, range.step));
          }}
          thumbLabel={thumbLabel}
          valueText={`${showAmount(value, lang)} ${unit}`}
        />
        {ticks && (
          <span aria-hidden className="pointer-events-none absolute inset-x-2 bottom-0 h-1.5">
            {ticks.map((tick) => (
              <span
                key={tick}
                className={cn(
                  "absolute top-0 h-1.5 w-px transition-colors duration-short",
                  tick <= amount ? "bg-primary" : "bg-muted-foreground/40",
                )}
                style={{ left: `${(clamp(tick, range.min, range.max) - range.min) * (100 / span)}%` }}
              />
            ))}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Input
          value={draft ?? showAmount(value, lang)}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            const whole = readTypedAmount(text);
            if (whole !== null) onValue(whole);
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-label={fieldLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn("h-8 w-[4.75rem] px-2.5 text-right font-mono text-[13px] tabular-nums", invalid && "border-warning")}
        />
        <span className="text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}
