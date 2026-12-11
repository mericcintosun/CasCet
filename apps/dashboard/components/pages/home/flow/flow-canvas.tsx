"use client";

import * as React from "react";
import { Bot, Wrench } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { Beam, BeamTrack } from "@/components/motion/beam";
import { toPathD, type FlowLayout } from "@/lib/flow/geometry";
import { FLOW_BEAMS, nodeStates, type FlowBeamId, type FlowBeamTone, type FlowFrame } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";
import { CascetOutline } from "./cascet-outline";
import { CasperLabel, CasperRail } from "./casper-rail";
import { FlowNode } from "./flow-node";
import { LimitRings } from "./limit-rings";
import { LimitsReadout } from "./limits-readout";

/** A lit path once its pulse has arrived: where the money went (or where the blocked call went back). */
const TRAIL: Record<FlowBeamTone, string> = {
  quiet: "text-stage-foreground opacity-30",
  signal: "text-primary opacity-70",
  settle: "text-flow opacity-70",
  refuse: "text-warning opacity-80",
};

export interface FlowCanvasProps {
  layout: FlowLayout;
  frame: FlowFrame;
  /** The beams this run has set off (lib/flow/timeline.ts beamsInFlight). */
  beams: readonly FlowBeamId[];
  /** Key of the run: a new run remounts its beams. */
  run: number;
  reduce: boolean;
  t: FlowDictionary;
  className?: string;
}

/**
 * One drawing of the diagram (wide or tall, lib/flow/geometry.ts) in a box of its aspect ratio: tracks, the
 * Casper rail, lit trails, travelling beams and the limit rings in an SVG; the three node buttons, the limits
 * checklist and the Casper label as HTML over it. Both drawings render (CSS shows the one that fits); only the
 * one on screen sets off beams.
 */
export function FlowCanvas({ layout, frame, beams, run, reduce, t, className }: FlowCanvasProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const shown = useShown(ref);
  const states = nodeStates(frame);
  const { nodes } = layout;
  const glyph = "h-[18px] w-[18px]";

  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ aspectRatio: `${layout.width} / ${layout.height}` }}>
      <CascetOutline layout={layout} />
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

      <LimitsReadout layout={layout} rings={frame.rings} t={t} />

      <FlowNode
        layout={layout}
        at={nodes.agent.at}
        side={nodes.agent.label}
        label={t.nodes.agent.label}
        note={t.nodes.agent.note}
        state={states.agent}
        glyph={<Bot aria-hidden className={glyph} strokeWidth={1.75} />}
      />
      <FlowNode
        layout={layout}
        at={nodes.cascet.at}
        side={nodes.cascet.label}
        label="CasCet"
        note={t.nodes.cascet.note}
        state={states.cascet}
        glyph={<LogoMark className="h-[22px] w-[22px] text-primary" />}
      />
      <FlowNode
        layout={layout}
        at={nodes.tool.at}
        side={nodes.tool.label}
        label={t.nodes.tool.label}
        note={t.nodes.tool.note}
        state={states.tool}
        glyph={<Wrench aria-hidden className={glyph} strokeWidth={1.75} />}
      />
      <CasperLabel layout={layout} label={t.nodes.casper.label} note={t.nodes.casper.note} settled={frame.ledger} />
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
