"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Ban, Check, CircleSlash } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { coverageText, usdText, type ConnectText } from "@/lib/connect-text";
import { limitCoverage, type QuoteTools } from "@/lib/limit-coverage";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { AmountField, Small } from "./field";
import { tokenUnit } from "./summary";
import type { ConnectFormState } from "./use-connect-form";

const COVERAGE_STYLE = {
  none: { Icon: Ban, className: "border-warning/40 bg-warning/[0.06] text-foreground [&>svg]:text-warning" },
  some: { Icon: CircleSlash, className: "border-border bg-muted/40 text-foreground [&>svg]:text-warning" },
  all: { Icon: Check, className: "border-primary/40 bg-primary/[0.06] text-foreground [&>svg]:text-primary" },
} as const;

/**
 * Part 2, how much the agent may spend: the two amounts in whole tokens, about how many dollars each is, and on a
 * listed gateway one plain line that says how many of its tools a call may pay for. The line changes as you type.
 */
export function AmountsPart({ f, t, quoteTools }: { f: ConnectFormState; t: ConnectText; quoteTools: readonly QuoteTools[] }) {
  const { lang } = useI18n();
  const { form } = f;
  const unit = tokenUnit(form.allowedAssets, t);
  const tools = f.quote ? (quoteTools.find((q) => q.gatewayId === f.quote!.gatewayId) ?? null) : null;
  const coverage = limitCoverage(f.quote, tools, form.allowedAssets, form.decimals, form.perCallRaw, form.sessionRaw);
  const line = coverage ? coverageText(coverage, t) : null;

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
      {line && (
        <div aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.p
              key={line.text}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: DURATION.short, ease: EASE.out } }}
              exit={{ opacity: 0, transition: { duration: DURATION.micro } }}
              className={cn("flex items-start gap-2.5 rounded-xl border px-4 py-3 text-pretty text-sm leading-relaxed", COVERAGE_STYLE[line.kind].className)}
            >
              {React.createElement(COVERAGE_STYLE[line.kind].Icon, { "aria-hidden": true, className: "mt-0.5 h-4 w-4 shrink-0" })}
              <span>{line.text}</span>
            </m.p>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
