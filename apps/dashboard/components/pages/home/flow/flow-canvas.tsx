"use client";

import * as React from "react";
import { LogoMark } from "@/components/logo";
import { Beam, BeamTrack } from "@/components/motion/beam";
import type { FlowExample } from "@/lib/flow/example";
import { toPathD, type FlowLayout } from "@/lib/flow/geometry";
import { formatAmount } from "@/lib/flow/readout";
import { FLOW_BEAMS, nodeStates, type FlowBeamId, type FlowBeamTone, type FlowFrame, type FlowScenario } from "@/lib/flow/timeline";
import type { Lang } from "@/lib/i18n/config";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";
import { BridgeOutline } from "./bridge-outline";
import { CasperLabel, CasperRail } from "./casper-rail";
import { FlowNode } from "./flow-node";
import { LimitRings } from "./limit-rings";
import { LimitsReadout } from "./limits-readout";
import { PriceChip } from "./price-chip";

/** A lit path once its pulse has arrived: where the money went (or where the refusal went back). */
const TRAIL: Record<FlowBeamTone, string> = {
  quiet: "text-stage-foreground opacity-30",
  signal: "text-primary opacity-70",
  settle: "text-flow opacity-70",
  refuse: "text-warning opacity-80",
};

export interface FlowCanvasProps {
  layout: FlowLayout;
  frame: FlowFrame;
  scenario: FlowScenario;
  example: FlowExample;
  /** The beams this run has set off (lib/flow/timeline.ts beamsInFlight). */
  beams: readonly FlowBeamId[];
  /** Key of the run: a new run remounts its beams. */
  run: number;
  reduce: boolean;
  t: FlowDictionary;
  lang: Lang;
  className?: string;
}

/**
 * One drawing of the diagram (wide or tall, lib/flow/geometry.ts) in a box of its aspect ratio: tracks, the
 * Casper rail, lit trails, travelling beams and the limit rings in an SVG; the node buttons, the limits readout,
 * the price chip and the Casper label as HTML over it. Both drawings render (CSS shows the one that fits); only
 * the one on screen sets off beams.
 */
export function FlowCanvas({ layout, frame, scenario, example, beams, run, reduce, t, lang, className }: FlowCanvasProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const shown = useShown(ref);
  const states = nodeStates(frame);
  const { nodes } = layout;

  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ aspectRatio: `${layout.width} / ${layout.height}` }}>
      <BridgeOutline layout={layout} />
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden focusable="false">
        {layout.tracks.map((points, i) => (
          <BeamTrack key={i} d={toPathD(points)} className="text-stage-muted/30" />
        ))}
        <CasperRail layout={layout} settled={frame.ledger} run={run} reduce={reduce} />
        {frame.trails.map((id) => (
          <path
            key={id}
            d={toPathD(layout.paths[id])}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={cn("animate-in fade-in duration-500", TRAIL[FLOW_BEAMS[id].tone])}
          />
        ))}
        {shown &&
          !reduce &&
          beams.map((id) => {
            const spec = FLOW_BEAMS[id];
            return (
              <Beam
                key={`${run}-${id}`}
                d={toPathD(layout.paths[id])}
                mode="once"
                tone={spec.tone === "quiet" ? "signal" : spec.tone}
                className={spec.tone === "quiet" ? "text-stage-foreground/75" : undefined}
                duration={spec.duration}
                segment={spec.segment}
                strokeWidth={spec.strokeWidth}
              />
            );
          })}
        <LimitRings layout={layout} rings={frame.rings} run={run} reduce={reduce} />
      </svg>

      <LimitsReadout layout={layout} rings={frame.rings} example={example} scenario={scenario} t={t} lang={lang} />
      <PriceChip layout={layout} gateway={frame.gateway} amount={formatAmount(example.price, lang)} token={example.token} />

      <FlowNode
        layout={layout}
        at={nodes.agent.at}
        side={nodes.agent.label}
        label={t.nodes.agent.label}
        note={t.nodes.agent.note}
        state={states.agent}
        glyph={
          <span aria-hidden className="flex items-baseline">
            {">"}
            <span className={cn(frame.agent === "waiting" && "animate-caret-blink")}>_</span>
          </span>
        }
      />
      <FlowNode
        layout={layout}
        at={nodes.bridge.at}
        side={nodes.bridge.label}
        label={t.nodes.bridge.label}
        note={t.nodes.bridge.note}
        state={states.bridge}
        glyph={<LogoMark className="h-[22px] w-[22px] text-primary" />}
      />
      <FlowNode
        layout={layout}
        at={nodes.gateway.at}
        side={nodes.gateway.label}
        label={t.nodes.gateway.label}
        note={t.nodes.gateway.note}
        state={states.gateway}
        glyph={<span aria-hidden>{frame.gateway === "idle" ? "–" : frame.gateway === "asked" ? "402" : "200"}</span>}
      />
      <FlowNode
        layout={layout}
        at={nodes.seller.at}
        side={nodes.seller.label}
        label={t.nodes.seller.label}
        note={t.nodes.seller.note}
        state={states.seller}
        glyph={<span aria-hidden className="text-[10px] tracking-tight">MCP</span>}
        detail={
          <span lang="en" className="font-mono">
            {example.tool}
          </span>
        }
      />
      <FlowNode
        layout={layout}
        at={nodes.facilitator.at}
        side={nodes.facilitator.label}
        label={t.nodes.facilitator.label}
        note={t.nodes.facilitator.note}
        state={states.facilitator}
        size="small"
        glyph={<span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />}
      />
      <CasperLabel layout={layout} note={t.nodes.casper.note} />
    </div>
  );
}

/** Whether the element has a size (the drawing CSS shows), measured after mount. */
function useShown(ref: React.RefObject<HTMLElement | null>): boolean {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setShown((entry?.contentRect.width ?? 0) > 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return shown;
}
