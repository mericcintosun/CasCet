"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { NumberTicker, formatTickerNumber } from "@/components/motion/number-ticker";
import { HoverPopover } from "@/components/shared/hover-popover";
import type { Lang } from "@/lib/i18n/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { usdDigits } from "@/lib/sell-estimator";
import type { PriceConversion } from "@/lib/sell-page";
import { cn } from "@/lib/utils";
import { SceneRow, type SceneCue } from "./scene-parts";
import { useSceneStep } from "./use-scene-step";

/** How long after the rows enter the dollar price turns into tokens, in ms. */
const CONVERT_MS = 520;

const STATUS = "inline-flex h-6 items-center rounded-md border px-2 font-mono text-[11px]";

export interface PriceSceneProps {
  t: SellDictionary["steps"]["price"];
  /** The excerpt's tools: one priced, one free, one neither. */
  tools: { priced: string; free: string; hidden: string };
  conversion: PriceConversion;
  lang: Lang;
  cue: SceneCue;
}

/**
 * Price: the three tools of the excerpt as the gateway offers them. The priced one shows its dollar price turning
 * into a token amount at the rate (the public test gateway's live rate when it could be read), the free one passes
 * without payment, and the one that is neither stays hidden, with the reason one tap away.
 */
export function PriceScene({ t, tools, conversion, lang, cue }: PriceSceneProps) {
  const { step, advance } = useSceneStep(cue, 2);
  const play = step < 2;

  React.useEffect(() => {
    if (step !== 1) return;
    const timer = window.setTimeout(advance, CONVERT_MS);
    return () => window.clearTimeout(timer);
  }, [step, advance]);

  const number = (value: number, digits: number) => formatTickerNumber(value, { locale: lang, decimals: digits });
  const rate = number(conversion.rate, conversion.rateDigits);
  // In the page's language ($0,02 in Turkish), like the token amount beside it; the excerpt keeps the config's "$0.02".
  const usd = formatTickerNumber(conversion.usd, { locale: lang, decimals: usdDigits(conversion.usd), prefix: "$" });

  return (
    <div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-black/30">
        <SceneRow play={play} index={0} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <code lang="en" className="font-mono text-sm text-stage-foreground">
            {tools.priced}
          </code>
          <span className="order-3 col-span-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-sm tabular-nums sm:order-none sm:col-span-1">
            <span className="text-stage-foreground">{usd}</span>
            <ArrowRight aria-hidden className="h-3.5 w-3.5 text-primary" />
            <span className="text-primary">
              <NumberTicker value={step >= 2 ? conversion.amount : 0} format={(n) => number(n, conversion.amountDigits)} duration={700} />
              {conversion.token && <span lang="en">{` ${conversion.token}`}</span>}
            </span>
            <span className="font-sans text-xs text-stage-muted">{t.perCall}</span>
          </span>
          <span className={cn(STATUS, "justify-self-end border-primary/50 text-primary")}>{t.priced}</span>
        </SceneRow>
        <SceneRow play={play} index={1} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <code lang="en" className="font-mono text-sm text-stage-foreground">
            {tools.free}
          </code>
          <span aria-hidden className="hidden font-mono text-sm text-stage-muted sm:block">
            $0
          </span>
          <span className={cn(STATUS, "justify-self-end border-border text-stage-foreground/80")}>{t.free}</span>
        </SceneRow>
        <SceneRow play={play} index={2} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <code lang="en" className="font-mono text-sm text-stage-muted line-through decoration-stage-muted/70">
            {tools.hidden}
          </code>
          <span aria-hidden className="hidden h-px w-full max-w-[12rem] bg-[repeating-linear-gradient(90deg,hsl(var(--border))_0_6px,transparent_6px_10px)] sm:block" />
          <HoverPopover
            trigger={t.hidden}
            triggerClassName={cn(STATUS, "justify-self-end border-dashed border-border text-stage-muted hover:border-stage-muted hover:text-stage-foreground")}
            contentClassName="text-sm"
            side="top"
            align="end"
          >
            <p className="text-pretty leading-relaxed text-muted-foreground">{t.hiddenNote}</p>
          </HoverPopover>
        </SceneRow>
      </ul>
      <p className="mt-4 text-pretty text-xs text-stage-muted">
        {conversion.live && conversion.token
          ? format(t.rateLive, { rate, token: conversion.token })
          : format(t.rateExample, { rate })}
      </p>
    </div>
  );
}
