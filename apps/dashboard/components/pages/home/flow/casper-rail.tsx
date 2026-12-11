"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { HoverPopover } from "@/components/shared/hover-popover";
import { pct, type FlowLayout } from "@/lib/flow/geometry";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

const BLOCK = 6;

/**
 * Casper's ledger under the drawing (SVG): a teal rail of blocks. When the payment lands, its block fills teal
 * and rings once. Reduced motion fills it without the ring.
 */
export function CasperRail({ layout, settled, run, reduce }: { layout: FlowLayout; settled: boolean; run: number; reduce: boolean }) {
  const { rail } = layout;
  return (
    <g className="text-flow">
      <line x1={rail.from} y1={rail.y} x2={rail.to} y2={rail.y} stroke="currentColor" strokeOpacity={0.35} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {rail.blocks.map((x, i) => {
        const lit = settled && i === rail.settleAt;
        return (
          <rect
            key={x}
            x={x - BLOCK / 2}
            y={rail.y - BLOCK / 2}
            width={BLOCK}
            height={BLOCK}
            rx={1.5}
            stroke="currentColor"
            strokeOpacity={lit ? 1 : 0.4}
            fill="currentColor"
            fillOpacity={lit ? 1 : 0}
            className="transition-[fill-opacity,stroke-opacity] duration-base"
            style={{ fill: lit ? undefined : "hsl(var(--stage))" }}
          />
        );
      })}
      {settled && !reduce && (
        <m.circle
          key={run}
          cx={rail.blocks[rail.settleAt]}
          cy={rail.y}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          initial={{ r: BLOCK / 2, opacity: 0.9 }}
          animate={{ r: BLOCK * 3.2, opacity: 0 }}
          transition={{ duration: DURATION.long, ease: EASE.out }}
        />
      )}
    </g>
  );
}

/**
 * The rail's name ("Casper test network") as a button that explains it (HoverPopover), placed over the drawing.
 * Quiet until a payment has landed on the rail.
 */
export function CasperLabel({ layout, label, note, settled }: { layout: FlowLayout; label: string; note: string; settled: boolean }) {
  const { at, align } = layout.rail.label;
  return (
    <div className="absolute" style={pct(layout, at)}>
      <HoverPopover
        openOnFocus
        side="top"
        trigger={
          <span
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium leading-none transition-colors duration-base",
              settled ? "text-stage-foreground" : "text-stage-muted",
            )}
          >
            <span aria-hidden className={cn("h-1.5 w-1.5 rounded-[2px] bg-flow transition-opacity duration-base", !settled && "opacity-50")} />
            <span className="underline decoration-stage-muted/50 decoration-dotted underline-offset-[3px] transition-colors duration-micro group-hover:decoration-flow">
              {label}
            </span>
          </span>
        }
        triggerClassName={cn(
          "group absolute top-0 block -translate-y-1/2 cursor-help rounded-md px-1 py-1",
          align === "end" ? "right-0" : align === "center" ? "left-0 -translate-x-1/2" : "left-0",
        )}
      >
        <p className="font-medium text-foreground">{label}</p>
        <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{note}</p>
      </HoverPopover>
    </div>
  );
}
