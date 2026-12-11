"use client";

import * as React from "react";
import { NumberTicker, formatTickerNumber } from "@/components/motion/number-ticker";
import type { Lang } from "@/lib/i18n/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { SellPageView } from "@/lib/sell-page";
import { usdDigits } from "@/lib/sell-estimator";
import { SceneRow, type SceneCue } from "./scene-parts";
import { useSceneStep } from "./use-scene-step";

/** How long after the rows start entering the prices count up, in ms. */
const COUNT_DELAY_MS = 380;

export interface PriceSceneProps {
  t: SellDictionary["steps"]["price"];
  /** The example tools and their dollar prices (EXAMPLE_PRICES of lib/sell-content.ts). */
  prices: SellPageView["steps"]["prices"];
  lang: Lang;
  cue: SceneCue;
}

/**
 * Set prices: three example tools as a buyer meets them. The rows enter one after another and each price counts up
 * to its dollar amount, written in the page's language ($0,02 in Turkish); the free tool says so.
 */
export function PriceScene({ t, prices, lang, cue }: PriceSceneProps) {
  // 1: the rows enter at $0. 2: the prices count up.
  const { step, advance } = useSceneStep(cue, 2);
  const play = typeof cue === "number";

  React.useEffect(() => {
    if (step !== 1) return;
    const timer = window.setTimeout(advance, COUNT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [step, advance]);

  const usd = (value: number) => formatTickerNumber(value, { locale: lang, decimals: usdDigits(value), prefix: "$" });

  return (
    <ul className="mx-auto max-w-xl divide-y divide-border overflow-hidden rounded-xl border border-border bg-black/30">
      {prices.map(({ tool, usd: price }, i) => (
        <SceneRow key={tool} play={play} index={i} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <span className="text-[15px] font-medium text-stage-foreground">{t.tools[tool]}</span>
          {price > 0 ? (
            <span className="flex items-baseline gap-2 tabular-nums">
              <span className="font-mono text-base text-primary">
                <NumberTicker value={step >= 2 ? price : 0} format={usd} duration={700} />
              </span>
              <span className="text-xs text-stage-muted">{t.perCall}</span>
            </span>
          ) : (
            <span className="inline-flex h-6 items-center rounded-md border border-border px-2 text-xs text-stage-foreground/80">{t.free}</span>
          )}
        </SceneRow>
      ))}
    </ul>
  );
}
