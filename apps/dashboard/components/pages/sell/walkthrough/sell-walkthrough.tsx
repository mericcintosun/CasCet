"use client";

import * as React from "react";
import { useInView } from "motion/react";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Lang } from "@/lib/i18n/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import type { SellPageView } from "@/lib/sell/page";
import { cn } from "@/lib/utils";
import { ConnectScene } from "./connect-scene";
import { PaidScene } from "./paid-scene";
import { PriceScene } from "./price-scene";
import { StagePanel } from "./scene-parts";
import { useActiveBar, useMeasuredHeight } from "./use-layout";

const STEPS = ["connect", "price", "paid"] as const;
type Step = (typeof STEPS)[number];
const isStep = (value: string): value is Step => (STEPS as readonly string[]).includes(value);

export interface SellWalkthroughProps {
  /** sell.steps */
  t: SellDictionary["steps"];
  /** The example tools of the "Set prices" step. */
  prices: SellPageView["steps"]["prices"];
  lang: Lang;
  className?: string;
}

/**
 * How selling works, as vertical tabs (Connect, Set prices, Get paid) beside an always-dark stage that shows the
 * chosen step working: a payment passing CasCet on its way to the server, the prices a buyer sees, the payment going
 * straight to the seller. Each stage ends on one plain line and a Replay button. The first step plays once when the
 * stage scrolls into view; a lime bar slides along the rail to the chosen step. Each trigger carries its step's
 * title and short text, so the whole story is in the server HTML; arrow keys move between the steps.
 */
export function SellWalkthrough({ t, prices, lang, className }: SellWalkthroughProps) {
  const { ui } = useI18n();
  const id = React.useId();
  const [step, setStep] = React.useState<Step>("connect");
  // Bumped when a scene should play from its start: the stage first comes into view, a step is picked, Replay.
  const [run, setRun] = React.useState(0);
  // With reduced motion every step shows its end state: nothing enters, counts or travels.
  const reduce = useReducedMotionAfterMount();
  const cue = run === 0 || reduce ? "done" : run;

  const stageRef = React.useRef<HTMLDivElement>(null);
  const seen = useInView(stageRef, { once: true, amount: 0.5 });
  React.useEffect(() => {
    if (seen && !reduce) setRun((r) => (r === 0 ? 1 : r));
  }, [seen, reduce]);

  // The sliding bar on the rail follows the chosen trigger.
  const listRef = React.useRef<HTMLDivElement>(null);
  const bar = useActiveBar(listRef, step);
  // The stage takes the height of the chosen step's panel with a transition, so the page under it glides.
  const [panelsRef, panelsHeight] = useMeasuredHeight<HTMLDivElement>();

  const choose = (value: string) => {
    if (!isStep(value)) return;
    setStep(value);
    setRun((r) => r + 1);
  };
  const replay = () => setRun((r) => r + 1);

  const footer = (note: string) => (
    <div className="flex items-center justify-between gap-4">
      <p className="text-pretty text-sm text-stage-foreground/85">{note}</p>
      {!reduce && (
        <button
          type="button"
          onClick={replay}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs text-stage-muted transition-colors duration-micro hover:bg-white/10 hover:text-stage-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          {ui.replay}
        </button>
      )}
    </div>
  );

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
              className="group flex-col items-start gap-0 whitespace-normal rounded-none py-3.5 pl-6 pr-2 text-left font-normal transition-colors duration-short hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none lg:py-5"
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
        ref={stageRef}
        className="col-span-4 -m-1 overflow-hidden p-1 transition-[height] duration-base ease-out-expo motion-reduce:transition-none md:col-span-6 lg:col-span-8"
        style={panelsHeight === null ? undefined : { height: panelsHeight + 8 }}
      >
        <div ref={panelsRef}>
          <TabsContent value="connect" className="mt-0">
            <StagePanel label={t.connect.sceneLabel} footer={footer(t.connect.note)}>
              <ConnectScene t={t.connect} cue={cue} />
            </StagePanel>
          </TabsContent>
          <TabsContent value="price" className="mt-0">
            <StagePanel label={t.price.sceneLabel} footer={footer(t.price.note)}>
              <PriceScene t={t.price} prices={prices} lang={lang} cue={cue} />
            </StagePanel>
          </TabsContent>
          <TabsContent value="paid" className="mt-0">
            <StagePanel label={t.paid.sceneLabel} footer={footer(t.paid.note)}>
              <PaidScene t={t.paid} cue={cue} />
            </StagePanel>
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}
