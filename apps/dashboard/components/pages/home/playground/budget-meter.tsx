"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { NumberTicker } from "@/components/motion/number-ticker";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { Lang } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { fractionDigits, showAmount } from "@/lib/playground/amounts";
import type { BudgetRow } from "@/lib/playground/session";
import { cn } from "@/lib/utils";

export interface BudgetMeterProps {
  t: {
    budgetTitle: string;
    budgetHint: string;
    budgetLeft: string;
    budgetOff: string;
    spent: string;
    newSession: string;
  };
  rows: readonly BudgetRow[];
  lang: Lang;
  onNewSession: () => void;
  /** The session limit just refused a call: the new-session button steps forward. */
  exhausted: boolean;
  className?: string;
}

/**
 * The session budget, one meter per token (the bridge caps each token separately): the bar drains and the number
 * counts down as calls are paid, and turns amber when a quarter or less is left. Without a session cap it shows
 * what each token has spent instead. "Start a new session" empties the log and the spending, as a bridge restart.
 */
export function BudgetMeter({ t, rows, lang, onNewSession, exhausted, className }: BudgetMeterProps) {
  const capped = rows.some((row) => row.cap !== null);
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          {t.budgetTitle}
          <span className="font-normal"> · {capped ? t.budgetHint : t.budgetOff}</span>
        </p>
        <Button
          type="button"
          variant={exhausted ? "outline" : "ghost"}
          size="sm"
          onClick={onNewSession}
          className={cn("-my-1 h-7 gap-1.5 px-2.5", exhausted && "border-primary/60 text-foreground")}
        >
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          {t.newSession}
        </Button>
      </div>
      <dl className="mt-3 grid gap-2.5">
        {rows.map((row) => (
          <div key={row.tokenId} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3">
            <dt className="font-mono text-xs text-muted-foreground">{row.symbol}</dt>
            <dd>
              {row.cap !== null && row.left !== null ? (
                <Progress
                  className="h-1"
                  value={row.share * 100}
                  tone={row.low ? "warn" : "signal"}
                  aria-label={`${t.budgetTitle} · ${row.symbol}`}
                  getValueLabel={() => format(t.budgetLeft, { left: showAmount(row.left!, lang), total: showAmount(row.cap!, lang) })}
                />
              ) : (
                <span aria-hidden className="block h-1.5 rounded-full border border-dashed border-muted-foreground/40" />
              )}
            </dd>
            <dd className="min-w-[6.5rem] text-right font-mono text-xs tabular-nums text-foreground">
              {row.cap !== null && row.left !== null ? (
                <>
                  <NumberTicker value={Number(row.left)} from={Number(row.left)} locale={lang} decimals={fractionDigits(row.left)} />
                  <span className="text-muted-foreground"> / {showAmount(row.cap, lang)}</span>
                </>
              ) : (
                <span className="text-muted-foreground">{format(t.spent, { amount: showAmount(row.spent, lang) })}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
