"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Lang } from "@/lib/i18n/config";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { SETTLE_TIMES } from "@/lib/sell-content";
import type { PriceConversion } from "@/lib/sell-page";
import { cn } from "@/lib/utils";
import { PaidPanel, PricePanel, WrapPanel } from "./step-panels";
import { useActiveBar, useMeasuredHeight } from "./use-layout";

const STEPS = ["wrap", "price", "paid"] as const;
type Step = (typeof STEPS)[number];
const isStep = (value: string): value is Step => (STEPS as readonly string[]).includes(value);

export interface SellWalkthroughProps {
  /** sell.steps */
  t: SellDictionary["steps"];
  wrap: { command: string; output: readonly string[] };
  price: { excerpt: string; tools: { priced: string; free: string; hidden: string }; conversion: PriceConversion };
  paid: { settle: typeof SETTLE_TIMES };
  lang: Lang;
  className?: string;
}

/**
 * How selling works, as vertical tabs (Wrap, Price, Get paid) beside an always-dark stage that shows the chosen step
 * working: a payment pulse through the gateway over the terminal that runs it, the prices as buyers meet them, the
 * transfer and its settle time. A lime bar slides along the rail to the chosen step. Each trigger carries its
 * step's title and short text, so the whole story is in the server HTML; arrow keys move between the steps.
 */
export function SellWalkthrough({ t, wrap, price, paid, lang, className }: SellWalkthroughProps) {
  const { ui } = useI18n();
  const id = React.useId();
  const [step, setStep] = React.useState<Step>("wrap");
  // Bumped when the visitor picks a step, so the scene of the step that opens plays from its start.
  const [run, setRun] = React.useState(0);
  // With reduced motion every step opens in its end state: nothing enters, counts or travels.
  const reduce = useReducedMotionAfterMount();
  const cue = run === 0 || reduce ? "done" : run;

  // The sliding bar on the rail follows the chosen trigger.
  const listRef = React.useRef<HTMLDivElement>(null);
  const bar = useActiveBar(listRef, step);
  // The stage takes the height of the chosen step's panel with a transition, so the page under it glides. (Until
  // it is measured the height is auto, and CSS does not animate from auto: the first measure applies at once.)
  const [panelsRef, panelsHeight] = useMeasuredHeight<HTMLDivElement>();

  const choose = (value: string) => {
    if (!isStep(value)) return;
    setStep(value);
    setRun((r) => r + 1);
  };

  return (
    <Tabs value={step} onValueChange={choose} orientation="vertical" className={cn("site-grid gap-y-8", className)}>
      <div className="col-span-4 md:col-span-6 lg:col-span-4">
        <TabsList
          ref={listRef}
          aria-label={t.tabsLabel}
          className="relative flex h-auto w-full flex-col items-stretch gap-0 rounded-none border-0 border-l border-border bg-transparent p-0"
        >
          {bar && (
            <span
              aria-hidden
              className={cn(
                "absolute -left-px top-0 h-px w-0.5 origin-top bg-primary motion-reduce:transition-none",
                bar.ready && "transition-transform duration-base ease-out-expo",
              )}
              style={{ transform: `translateY(${bar.top}px) scaleY(${bar.height})` }}
            />
          )}
          {STEPS.map((s) => (
            <TabsTrigger
              key={s}
              value={s}
              data-step={s}
              aria-labelledby={`${id}-${s}-title`}
              aria-describedby={`${id}-${s}-body`}
              className="group flex-col items-start gap-0 whitespace-normal rounded-none py-3.5 pl-6 pr-2 text-left font-normal transition-colors duration-short hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-foreground lg:py-5"
            >
              <span id={`${id}-${s}-title`} className="text-heading text-muted-foreground transition-colors duration-short group-hover:text-foreground group-data-[state=active]:text-foreground">
                {t[s].title}
              </span>
              {/* Below lg the stage sits under the list: only the chosen step keeps its text, so the stage stays near. */}
              <span
                id={`${id}-${s}-body`}
                className="mt-2 hidden max-w-[42ch] text-pretty text-sm leading-relaxed text-muted-foreground group-data-[state=active]:block lg:block"
              >
                {t[s].body}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {/* p-1 -m-1: room inside the clipping box for the panel's focus ring and the stage's hairline ring. */}
      <div
        className="col-span-4 -m-1 overflow-hidden p-1 transition-[height] duration-base ease-out-expo motion-reduce:transition-none md:col-span-6 lg:col-span-8"
        style={panelsHeight === null ? undefined : { height: panelsHeight + 8 }}
      >
        <div ref={panelsRef}>
          <TabsContent value="wrap" className="mt-0">
            <WrapPanel t={t} command={wrap.command} output={wrap.output} replayLabel={ui.replay} cue={cue} />
          </TabsContent>
          <TabsContent value="price" className="mt-0">
            <PricePanel t={t} excerpt={price.excerpt} tools={price.tools} conversion={price.conversion} lang={lang} cue={cue} />
          </TabsContent>
          <TabsContent value="paid" className="mt-0">
            <PaidPanel t={t} settle={paid.settle} cue={cue} />
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}
