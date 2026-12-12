"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Ban, Check, CircleSlash } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { tokenUnit } from "@/lib/connect/summary";
import { coverageText, usdText, type ConnectText } from "@/lib/connect/text";
import { format } from "@/lib/i18n/format";
import { limitCoverage, type QuoteTools } from "@/lib/connect/limit-coverage";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { AmountField, Small } from "./field";
import type { ConnectFormState } from "./use-connect-form";

const COVERAGE_STYLE = {
  none: { Icon: Ban, className: "border-warning/40 bg-warning/[0.06]", icon: "text-warning" },
  some: { Icon: CircleSlash, className: "border-border bg-muted/40", icon: "text-warning" },
  all: { Icon: Check, className: "border-primary/40 bg-primary/[0.06]", icon: "text-primary" },
} as const;

/**
 * Part 2, how much the agent may spend: the two amounts in whole tokens, about how many dollars each is, and on a
 * listed gateway one plain line that says how many of its tools a call may pay for. The line changes as you type;
 * while some tools are out of reach it offers the limit that covers them all.
 */
export function AmountsPart({ f, t, quoteTools }: { f: ConnectFormState; t: ConnectText; quoteTools: readonly QuoteTools[] }) {
  const { lang } = useI18n();
  const { form } = f;
  const unit = tokenUnit(form.allowedAssets, t);
  const tools = f.quote ? (quoteTools.find((q) => q.gatewayId === f.quote!.gatewayId) ?? null) : null;
  const coverage = limitCoverage(f.quote, tools, form.allowedAssets, form.decimals, form.perCallRaw);
  const line = coverage ? coverageText(coverage, t) : null;
  const style = line ? COVERAGE_STYLE[line.kind] : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <AmountField
          id="per-call"
          label={t.limits.perCall.label}
          unit={unit}
          value={f.values.perCall}
          onChange={(x) => f.setValue("perCall", x)}
          result={form.perCall}
          usd={usdText(f.quote, form.allowedAssets, form.perCallRaw, t, lang)}
          placeholder="1"
          t={t}
        />
        <AmountField
          id="session"
          label={t.limits.perSession.label}
          unit={unit}
          value={f.values.session}
          onChange={(x) => f.setValue("session", x)}
          result={form.session}
          usd={usdText(f.quote, form.allowedAssets, form.sessionRaw, t, lang)}
          placeholder="60"
          t={t}
        />
      </div>
      <Small>{t.limits.sessionLine}</Small>
      {coverage && line && style && (
        <div className={cn("flex flex-col gap-3 rounded-xl border px-4 py-3 transition-colors duration-base sm:flex-row sm:items-center sm:justify-between", style.className)}>
          <div aria-live="polite" className="min-w-0">
            <AnimatePresence mode="popLayout" initial={false}>
              <m.p
                key={line.text}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: { duration: DURATION.short, ease: EASE.out } }}
                exit={{ opacity: 0, transition: { duration: DURATION.micro } }}
                className="flex items-start gap-2.5 text-pretty text-sm leading-relaxed"
              >
                <style.Icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", style.icon)} />
                <span>{line.text}</span>
              </m.p>
            </AnimatePresence>
          </div>
          {line.kind !== "all" && (
            <Button type="button" variant="outline" size="sm" className="shrink-0 self-start sm:self-center" onClick={() => f.setValue("perCall", coverage.enough)}>
              {format(t.limits.coverage.raise, { amount: `${coverage.enough} ${coverage.symbol}` })}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
