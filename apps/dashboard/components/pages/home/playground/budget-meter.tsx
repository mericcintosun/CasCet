"use client";

import * as React from "react";
import { Progress } from "@/components/ui/progress";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

export interface BudgetMeterRow {
  id: string;
  /** The token's name ("WCSPR"); written only when there is more than one row. */
  token: string;
  /** "$0.03" */
  left: string;
  /** "$0.05" */
  total: string;
  /** What is left, 0..1. */
  share: number;
  /** Nearly empty: the bar turns amber. */
  low: boolean;
}

export interface BudgetMeterProps {
  /** "Left this session" */
  title: string;
  /** "{left} of {total}" */
  leftOf: string;
  rows: readonly BudgetMeterRow[];
  className?: string;
}

/**
 * What is left of the session limit: a bar that drains as calls are paid and turns amber when a quarter or less
 * is left. One bar while the agent pays in one token; a bar per token once it may pay in two.
 */
export function BudgetMeter({ title, leftOf, rows, className }: BudgetMeterProps) {
  const many = rows.length > 1;
  return (
    <div className={className}>
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <dl className="mt-2.5 grid gap-2.5">
        {rows.map((row) => {
          const text = format(leftOf, { left: row.left, total: row.total });
          return (
            <div key={row.id} className={cn("grid items-center gap-x-3", many ? "grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]")}>
              {many && <dt className="truncate text-xs text-muted-foreground">{row.token}</dt>}
              {!many && <dt className="sr-only">{row.token}</dt>}
              <dd>
                <Progress
                  className="h-1.5"
                  value={row.share * 100}
                  tone={row.low ? "warn" : "signal"}
                  aria-label={many ? `${title} · ${row.token}` : title}
                  getValueLabel={() => text}
                />
              </dd>
              <dd aria-hidden className="min-w-[7rem] text-right font-mono text-xs tabular-nums text-foreground">
                {text}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
