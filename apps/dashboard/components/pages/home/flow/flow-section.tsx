"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import type { FlowExample } from "@/lib/flow/example";
import { FLOW_LAYOUTS } from "@/lib/flow/geometry";
import { beamsInFlight, phaseSpans } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";
import { FlowCanvas } from "./flow-canvas";
import { FlowControls } from "./flow-controls";
import { FlowOutcome } from "./flow-outcome";
import { FlowSteps, type FlowStep } from "./flow-steps";
import { useFlowRun } from "./use-flow-run";

export interface FlowSectionProps {
  t: FlowDictionary;
  steps: readonly FlowStep[];
  /** The bridge's refusal line, on one line (flow-diagram.tsx joins refusalOutput()). */
  refusal: string;
  example: FlowExample;
  heading?: React.ReactNode;
  className?: string;
}

/**
 * Container queries, so the diagram fits wherever the page puts it: from 56rem of its own width the steps sit in
 * 4 of 12 columns beside an 8-column stage; narrower, they stack (heading, stage, steps). The wide drawing shows
 * from 34rem, the tall one below.
 */
const SPLIT = {
  heading: "[@container(min-width:56rem)]:col-span-4 [@container(min-width:56rem)]:row-start-1",
  stage: "[@container(min-width:56rem)]:col-span-8 [@container(min-width:56rem)]:col-start-5 [@container(min-width:56rem)]:row-span-2 [@container(min-width:56rem)]:row-start-1",
  steps: "[@container(min-width:56rem)]:col-span-4 [@container(min-width:56rem)]:col-start-1 [@container(min-width:56rem)]:row-start-2",
};

/**
 * The payment flow diagram with its steps: the client half of FlowDiagram (flow-diagram.tsx). It owns the clock
 * (use-flow-run.ts) and hands each part the frame it shows.
 */
export function FlowSection({ t, steps, refusal, example, heading, className }: FlowSectionProps) {
  const { lang, ui } = useI18n();
  const stage = React.useRef<HTMLDivElement>(null);
  const flow = useFlowRun(stage, refusal.length);
  const { frame, script, run, reduce } = flow;
  const beams = React.useMemo(() => beamsInFlight(script, flow.from, flow.cursor), [script, flow.from, flow.cursor]);
  const spans = React.useMemo(() => phaseSpans(script), [script]);

  const canvas = { frame, scenario: flow.scenario, example, beams, run, reduce, t, lang };
  return (
    <div className={cn("[container-type:inline-size]", className)}>
      <div className="grid grid-cols-1 gap-y-10 [@container(min-width:56rem)]:grid-cols-12 [@container(min-width:56rem)]:gap-x-6 [@container(min-width:56rem)]:gap-y-8">
        {heading && <div className={cn("min-w-0", SPLIT.heading)}>{heading}</div>}

        <figure aria-label={t.label} className={cn("min-w-0 self-start rounded-2xl ring-1 ring-border", SPLIT.stage)}>
          <div ref={stage} className="dark stage relative overflow-hidden rounded-2xl border border-stage-border">
            <FlowControls
              scenario={flow.scenario}
              onScenario={flow.choose}
              active={flow.active}
              onTogglePlay={flow.togglePause}
              onReplay={flow.replay}
              still={reduce}
              t={t}
              replayLabel={ui.replay}
              className="relative z-10 border-b border-stage-border px-3 py-2.5 sm:px-4"
            />
            <div className="relative px-3 py-6 sm:px-5 [@container(min-width:34rem)]:py-8">
              <div aria-hidden className="hairline-grid edge-fade-radial pointer-events-none absolute inset-0 opacity-60" />
              <FlowCanvas layout={FLOW_LAYOUTS.wide} {...canvas} className="hidden [@container(min-width:34rem)]:block" />
              <FlowCanvas layout={FLOW_LAYOUTS.tall} {...canvas} className="mx-auto max-w-[26rem] [@container(min-width:34rem)]:hidden" />
            </div>
            <FlowOutcome
              outcome={frame.outcome}
              refusal={refusal}
              animate={flow.playing && !reduce}
              announce={flow.touched}
              t={t}
              className="border-t border-stage-border px-4 py-3.5 sm:px-5"
            />
          </div>
        </figure>

        <FlowSteps
          steps={steps}
          phase={frame.phase}
          spans={spans}
          run={run}
          running={flow.running}
          playing={flow.playing}
          onSeek={flow.seek}
          label={t.stepsLabel}
          className={cn("min-w-0", SPLIT.steps)}
        />
      </div>
    </div>
  );
}
