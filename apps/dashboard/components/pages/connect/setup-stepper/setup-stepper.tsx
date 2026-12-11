"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { readConnectStart, type ConnectNetwork, type ConnectStart, type GatewayQuote } from "@/lib/connect-config";
import { CONNECT_STEPS, nextStep, previousStep, type ConnectStepId } from "@/lib/connect-form";
import { stepSummaries } from "@/lib/connect-step-summary";
import type { ConnectText } from "@/lib/connect-text";
import type { TokenSuggestion } from "@/lib/connect-tokens";
import { format } from "@/lib/i18n/format";
import type { QuoteTools } from "@/lib/limit-coverage";
import { ConfigPreview, PREVIEW_ID } from "./config-preview";
import { StepNav } from "./step-nav";
import { StepPanel, stepTitleId, type FocusRequest } from "./step-panel";
import { ClientStep, outputName } from "./steps/client-step";
import { GatewayStep } from "./steps/gateway-step";
import { KeyStep } from "./steps/key-step";
import { LimitsStep } from "./steps/limits-step";
import { TokensStep } from "./steps/tokens-step";
import { useConnectForm } from "./use-connect-form";

export interface SetupStepperProps {
  t: ConnectText;
  /** The live prices of the preset gateways (read on the server). */
  quotes: readonly GatewayQuote[];
  /** The tool ids behind each quote's prices, for the price ruler. */
  quoteTools: readonly QuoteTools[];
  suggestions: Readonly<Record<ConnectNetwork, readonly TokenSuggestion[]>>;
}

/**
 * /connect's setup: the five steps on the left, the live setup on the right. The link decides where the form
 * starts (readConnectStart): ?preset=public-test fills in the listed gateway without a warning, any other parameter
 * fills in "Another gateway" under one, and no link selects mainnet. Another link to the page starts over.
 * Everything runs in the browser. Render it inside <Suspense> (useSearchParams).
 */
export function SetupStepper(props: SetupStepperProps) {
  const params = useSearchParams();
  const query = params.toString();
  const start = React.useMemo(() => readConnectStart(new URLSearchParams(query)), [query]);
  return <Stepper key={query} start={start} {...props} />;
}

function Stepper({ start, t, quotes, quoteTools, suggestions }: SetupStepperProps & { start: ConnectStart }) {
  const { lang } = useI18n();
  const f = useConnectForm(start, quotes);
  const [step, setStep] = React.useState<ConnectStepId>("gateway");
  const [peek, setPeek] = React.useState<ConnectStepId | null>(null);
  const [focus, setFocus] = React.useState<FocusRequest | null>(null);
  const seq = React.useRef(0);

  /** Open a step; with `focusId`, put the focus on that element once the step shows. */
  const open = (target: ConnectStepId, focusId: string | null) => {
    setStep(target);
    setFocus(focusId ? { step: target, id: focusId, seq: ++seq.current } : null);
  };
  /** A "go to" link: the step, then its field (or its heading). */
  const jump = (target: ConnectStepId, focusId: string | null) => open(target, focusId ?? stepTitleId(target));
  /** "Skip to your setup" / "Go to your setup": the focus moves to the preview, which scrolls into view if needed. */
  const toPreview = () => {
    const el = document.getElementById(PREVIEW_ID);
    if (!el) return;
    el.focus({ preventScroll: true });
    const top = el.getBoundingClientRect().top;
    if (top < 80 || top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: top - 96, behavior: reduce ? "auto" : "smooth" });
    }
  };

  const summaries = stepSummaries(
    { usingListed: f.usingListed, form: f.form, values: f.values, shared: f.shared, outputName: outputName(f.output, t) },
    t,
    lang,
  );
  const items = CONNECT_STEPS.map((id) => ({ id, label: t.steps[id].label, state: f.states[id], summary: summaries[id] }));
  const prev = previousStep(step);
  const next = nextStep(step);
  const focusId = focus && focus.step === step ? focus.id : null;

  let body: React.ReactNode;
  switch (step) {
    case "gateway":
      body = <GatewayStep f={f} t={t} quotes={quotes} onSkip={toPreview} />;
      break;
    case "key":
      body = <KeyStep f={f} t={t} />;
      break;
    case "limits":
      body = <LimitsStep f={f} t={t} quoteTools={quoteTools} focusId={focusId} onJump={jump} />;
      break;
    case "tokens":
      body = <TokensStep f={f} t={t} suggestions={suggestions} focusId={focusId} />;
      break;
    case "client":
      body = <ClientStep f={f} t={t} focusId={focusId} />;
      break;
  }

  const footer = (
    <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
      {prev ? (
        <Button type="button" variant="ghost" className="-ml-3 gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => open(prev, stepTitleId(prev))}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {t.steps.back}
        </Button>
      ) : (
        <span />
      )}
      {next ? (
        <Button type="button" className="group gap-1.5" onClick={() => open(next, stepTitleId(next))}>
          {format(t.steps.next, { step: t.steps[next].label })}
          <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
        </Button>
      ) : (
        <Button type="button" className="group gap-1.5" onClick={toPreview}>
          {t.steps.finish}
          {/* The setup is to the right from lg, above below it. */}
          <ArrowRight aria-hidden className="h-4 w-4 -rotate-90 transition-transform duration-short ease-out-expo lg:rotate-0 lg:group-hover:translate-x-0.5" />
        </Button>
      )}
    </div>
  );

  return (
    <div className="site-grid items-start gap-y-8">
      <div className="col-span-4 min-w-0 md:col-span-6 lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-border bg-card lg:grid lg:min-h-[40rem] lg:grid-cols-[12.5rem_minmax(0,1fr)]">
          <StepNav
            items={items}
            active={step}
            onSelect={(s) => open(s, null)}
            onPeek={setPeek}
            t={t}
            className="border-b border-border lg:border-b-0 lg:border-r"
          />
          <StepPanel
            step={step}
            count={format(t.steps.count, { n: CONNECT_STEPS.indexOf(step) + 1, total: CONNECT_STEPS.length })}
            title={t.steps[step].title}
            lead={t.steps[step].lead}
            focus={focus}
            footer={footer}
          >
            {body}
          </StepPanel>
        </div>
      </div>
      <div className="order-first col-span-4 min-w-0 md:col-span-6 lg:sticky lg:top-24 lg:order-none lg:col-span-5">
        <ConfigPreview f={f} t={t} markStep={peek ?? step} onJump={jump} />
      </div>
    </div>
  );
}
