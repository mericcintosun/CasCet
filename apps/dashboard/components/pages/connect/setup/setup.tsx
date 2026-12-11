"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import type { ConnectNetwork } from "@/lib/connect/config";
import { DETAILS_INPUT_IDS } from "@/lib/connect/form";
import type { QuoteTools } from "@/lib/connect/limit-coverage";
import type { GatewayQuote } from "@/lib/connect/quote";
import { readConnectStart, type ConnectStart } from "@/lib/connect/start";
import type { ConnectText } from "@/lib/connect/text";
import type { TokenSuggestion } from "@/lib/connect/tokens";
import { AmountsPart } from "./amounts-part";
import { PartHeading } from "./part-heading";
import { SetupBox } from "./setup-box";
import { SetupDetails } from "./setup-details";
import { useConnectForm } from "./use-connect-form";
import { WherePart } from "./where-part";

export interface SetupProps {
  t: ConnectText;
  /** The live prices of the preset gateways (read on the server). */
  quotes: readonly GatewayQuote[];
  /** The tool ids behind each quote's prices, for the line under the amounts. */
  quoteTools: readonly QuoteTools[];
  suggestions: Readonly<Record<ConnectNetwork, readonly TokenSuggestion[]>>;
}

/**
 * /connect's setup: where the agent may pay, the two amounts, then the one box to copy; everything else waits
 * behind "Show setup details". The link decides where the form starts (readConnectStart): ?preset=public-test
 * fills in the public test gateway without a warning, any other parameter fills in "Another gateway" under one,
 * and no link selects mainnet. Another link to the page starts over. Everything runs in the browser. Render it
 * inside <Suspense> (useSearchParams).
 */
export function Setup(props: SetupProps) {
  const params = useSearchParams();
  const query = params.toString();
  const start = React.useMemo(() => readConnectStart(new URLSearchParams(query)), [query]);
  return <SetupForm key={query} start={start} {...props} />;
}

function SetupForm({ start, t, quotes, quoteTools, suggestions }: SetupProps & { start: ConnectStart }) {
  const f = useConnectForm(start, quotes);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [focus, setFocus] = React.useState<{ id: string; seq: number } | null>(null);
  const seq = React.useRef(0);

  /** Put the cursor in a field; a field of the setup details opens them first. */
  const focusField = (id: string) => {
    if (DETAILS_INPUT_IDS.has(id)) setDetailsOpen(true);
    setFocus({ id, seq: ++seq.current });
  };

  React.useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(focus.id);
    if (!el) return;
    el.focus({ preventScroll: true });
    // The details open with a short height reveal: scroll once the field has its place.
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }), reduce ? 0 : 340);
    return () => window.clearTimeout(timer);
  }, [focus]);

  return (
    <div className="space-y-6">
      <div className="site-grid items-start gap-y-8">
        <div className="col-span-4 min-w-0 divide-y divide-border md:col-span-6 lg:col-span-7 lg:pr-6">
          <section aria-labelledby="part-where-title" className="space-y-5 pb-10">
            <PartHeading n={1} id="part-where-title" title={t.steps.where.title} />
            <WherePart f={f} t={t} suggestions={suggestions[f.network]} />
          </section>
          <section aria-labelledby="part-amounts-title" className="space-y-5 pt-10">
            <PartHeading n={2} id="part-amounts-title" title={t.steps.amounts.title} />
            <AmountsPart f={f} t={t} quoteTools={quoteTools} />
          </section>
        </div>
        <div className="col-span-4 min-w-0 md:col-span-6 lg:sticky lg:top-24 lg:col-span-5">
          <SetupBox f={f} t={t} onFocusField={focusField} />
        </div>
      </div>
      <SetupDetails f={f} t={t} open={detailsOpen} onOpenChange={setDetailsOpen} />
    </div>
  );
}
