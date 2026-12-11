"use client";

import * as React from "react";
import { HoverPopover } from "@/components/shared/hover-popover";
import { pct, type FlowLayout, type LabelSide, type Point } from "@/lib/flow/geometry";
import type { NodeState } from "@/lib/flow/timeline";
import { cn } from "@/lib/utils";

/** Lime = paid, amber = refused, teal = settled on Casper; nothing else is coloured. */
const TONE: Record<NodeState, string> = {
  idle: "border-stage-border text-stage-muted",
  active: "border-stage-foreground/35 text-stage-foreground",
  paid: "border-primary/80 text-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.14),0_0_24px_-6px_hsl(var(--primary)/0.6)]",
  refused: "border-warning/80 text-warning shadow-[0_0_0_4px_hsl(var(--warning)/0.14),0_0_24px_-6px_hsl(var(--warning)/0.55)]",
  settled: "border-flow/80 text-flow shadow-[0_0_0_4px_hsl(var(--flow)/0.14),0_0_24px_-6px_hsl(var(--flow)/0.55)]",
};

/**
 * Where the label goes around the glyph (lib/flow/geometry.ts LabelSide). Labels sit on the stage's colour with
 * 6px of padding, so they cut the lines they cross; the offsets allow for that padding.
 */
const SIDE: Record<LabelSide, string> = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2 text-center",
  bottom: "left-1/2 top-full mt-2 -translate-x-1/2 text-center",
  right: "left-full top-1/2 ml-1.5 -translate-y-1/2 text-left",
  "above-start": "-left-1.5 bottom-full mb-2 text-left",
  "above-end": "bottom-full left-full mb-1 text-left",
};

export interface FlowNodeProps {
  layout: FlowLayout;
  at: Point;
  side: LabelSide;
  label: string;
  /** The popover's one sentence. */
  note: string;
  state: NodeState;
  /** What the glyph box shows (a mark, a status code). */
  glyph: React.ReactNode;
  /** A line of data under the label (program text: pass it with its own lang). */
  detail?: React.ReactNode;
  /** small: the facilitator's round junction. */
  size?: "default" | "small";
  className?: string;
}

/**
 * One node of the diagram: a glyph on the path with its label, as one button that explains the node in a popover
 * on hover, on keyboard focus and on tap (HoverPopover). Placed at `at` (viewBox units) over the drawing.
 */
export function FlowNode({ layout, at, side, label, note, state, glyph, detail, size = "default", className }: FlowNodeProps) {
  return (
    <div className={cn("absolute", className)} style={pct(layout, at)}>
      <HoverPopover
        openOnFocus
        side="top"
        trigger={
          <>
            <span
              className={cn(
                "flex items-center justify-center border bg-stage font-mono leading-none transition-[color,border-color,box-shadow] duration-base ease-out-expo",
                size === "small" ? "h-7 w-7 rounded-full text-[10px]" : "h-10 w-10 rounded-lg text-[12px]",
                TONE[state],
              )}
            >
              {glyph}
            </span>
            <span className={cn("absolute whitespace-nowrap rounded-sm bg-stage px-1.5 text-[13px] font-medium leading-tight text-stage-foreground", SIDE[side])}>
              <span className="underline decoration-stage-muted/50 decoration-dotted underline-offset-[3px] transition-colors duration-micro group-hover:decoration-primary">
                {label}
              </span>
              {detail && <span className="mt-1 block text-[11px] font-normal leading-none text-stage-muted">{detail}</span>}
            </span>
          </>
        }
        triggerClassName={cn(
          "group absolute left-0 top-0 block -translate-x-1/2 -translate-y-1/2 cursor-help",
          size === "small" ? "rounded-full" : "rounded-lg",
        )}
      >
        <p className="font-medium text-foreground">{label}</p>
        <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{note}</p>
      </HoverPopover>
    </div>
  );
}
