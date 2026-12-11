"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { formatTickerNumber, NumberTicker } from "@/components/motion/number-ticker";
import { LiveDot } from "@/components/shared/live-dot";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { PRICE_CENTS, stepCents, tokenAmountForUsd, usdOfCents } from "@/lib/seller-pricing";
import { cn } from "@/lib/utils";

const fractionDigits = (decimal: string) => decimal.split(".")[1]?.length ?? 0;

/** The key of a tool's price in cascet.config.json ("pricing.tools.<tool>.price"). */
const CONFIG_PRICE_KEY = "price";

/**
 * The instrument of "Price each tool": pick a tool of the public test gateway (its live price per call), step the
 * price a cent at a time, and watch the config line and the token amount a buyer pays follow, at the gateway's own
 * rate. Only the visitor's numbers change: nothing is sent anywhere. Screen readers hear the new price and amount
 * after a press.
 */
export function PriceStepper({ t, lang }: { t: HomeView["sellers"]["price"]; lang: Lang }) {
  const tools = t.tools;
  const [toolId, setToolId] = React.useState(tools[0]!.toolId);
  const tool = tools.find((x) => x.toolId === toolId) ?? tools[0]!;
  const [cents, setCents] = React.useState(tool.cents);
  const [pressed, setPressed] = React.useState(false);

  const usd = usdOfCents(cents);
  const amount = tool.perUsd ? tokenAmountForUsd(usd, tool.perUsd) : null;
  const atLivePrice = tool.live && cents === tool.cents;
  const priceText = formatTickerNumber(cents / 100, { locale: lang, decimals: 2, prefix: "$" });
  const amountText = amount && `${formatTickerNumber(Number(amount), { locale: lang, decimals: fractionDigits(amount) })} ${tool.token ?? ""}`.trim();

  const select = (next: string) => {
    const found = tools.find((x) => x.toolId === next);
    if (!found) return;
    setToolId(found.toolId);
    setCents(found.cents);
  };
  const step = (direction: 1 | -1) => {
    setPressed(true);
    setCents((c) => stepCents(c, direction));
  };

  return (
    <div className="space-y-4">
      {tools.length > 1 && (
        <ToggleGroup
          type="single"
          value={toolId}
          onValueChange={(next) => next && select(next)}
          aria-label={t.toolsLabel}
          variant="outline"
          size="sm"
          className="justify-start"
        >
          {tools.map((x) => (
            <ToggleGroupItem key={x.toolId} value={x.toolId} lang="en" className="font-mono text-[11px]">
              {x.toolId}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      <pre lang="en" className="dark stage whitespace-pre-wrap break-words rounded-xl border border-stage-border px-4 py-3 font-mono text-xs leading-relaxed text-stage-muted sm:text-[13px]">
        {/* one line of cascet.config.json: program text, so its key names stay English */}
        <code>
          <span className="text-stage-foreground">{JSON.stringify(tool.toolId)}</span>
          {": { "}
          <span className="text-stage-foreground">{JSON.stringify(CONFIG_PRICE_KEY)}</span>
          {": "}
          <span key={cents} className={cn("rounded-sm text-primary", pressed && "animate-line-flash")}>
            {JSON.stringify(`$${usd}`)}
          </span>
          {" }"}
        </code>
      </pre>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <p className="font-mono text-label text-muted-foreground">{t.priceLabel}</p>
          <div className="mt-2 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t.lower}
              disabled={cents <= PRICE_CENTS.min}
              onClick={() => step(-1)}
              className="h-9 w-9 active:scale-95"
            >
              <Minus aria-hidden className="h-4 w-4" />
            </Button>
            <NumberTicker value={cents / 100} decimals={2} locale={lang} prefix="$" duration={320} className="min-w-[4.5ch] text-center font-mono text-2xl font-semibold tracking-tight" />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t.raise}
              disabled={cents >= PRICE_CENTS.max}
              onClick={() => step(1)}
              className="h-9 w-9 active:scale-95"
            >
              <Plus aria-hidden className="h-4 w-4" />
            </Button>
          </div>
          <p className={cn("mt-2 flex h-4 items-center gap-1.5 text-xs text-muted-foreground transition-opacity duration-short", !atLivePrice && "opacity-0")} aria-hidden={!atLivePrice}>
            <LiveDot tone="signal" pulse={false} className="h-1.5 w-1.5" />
            {t.live}
          </p>
        </div>
        {amount && (
          <div className="sm:text-right">
            <p className="font-mono text-label text-muted-foreground">{t.pays}</p>
            <p className="mt-2 font-mono text-lg font-semibold">
              <NumberTicker value={Number(amount)} decimals={fractionDigits(amount)} locale={lang} duration={320} />{" "}
              <span className="text-sm font-normal text-muted-foreground">{tool.token}</span>
            </p>
          </div>
        )}
      </div>

      <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
        {tool.perUsd && tool.token
          ? format(t.rate, { rate: formatTickerNumber(Number(tool.perUsd), { locale: lang, decimals: fractionDigits(tool.perUsd) }), token: tool.token })
          : t.noRate}
      </p>

      <p role="status" aria-live="polite" className="sr-only">
        {pressed ? `${t.priceLabel}: ${priceText}${amountText ? ` · ${t.pays}: ${amountText}` : ""}` : ""}
      </p>
    </div>
  );
}
