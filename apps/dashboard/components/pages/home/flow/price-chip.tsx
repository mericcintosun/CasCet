"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { pct, type FlowLayout } from "@/lib/flow/geometry";
import type { GatewayState } from "@/lib/flow/timeline";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

/** Beside a 40px glyph: 8px above it, or 10px to its right (the chip's own translate is on the motion element). */
const SIDE = {
  top: "bottom-[28px] left-0 -translate-x-1/2",
  right: "left-[30px] top-0 -translate-y-1/2",
} as const;

/**
 * The price the gateway names in its 402 ("5.85 WCSPR"; the gateway's glyph shows the status code), shown once
 * it has answered: quiet while it waits for a payment, lime with a check once paid. Decorative for screen
 * readers: the readout and the outcome say it in words.
 */
export function PriceChip({ layout, gateway, amount, token }: { layout: FlowLayout; gateway: GatewayState; amount: string; token: string }) {
  const { node, side } = layout.priceChip;
  const shown = gateway !== "idle";
  return (
    <div className="pointer-events-none absolute" style={pct(layout, layout.nodes[node].at)} aria-hidden>
      <div className={cn("absolute", SIDE[side])}>
        <m.span
          initial={false}
          animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 4 }}
          transition={{ duration: DURATION.base, ease: EASE.out }}
          className={cn(
            "flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-stage px-2 py-1 font-mono text-[11px] leading-none tabular-nums transition-colors duration-base",
            gateway === "paid" ? "border-primary/60 text-primary" : "border-stage-border text-stage-foreground",
          )}
        >
          {gateway === "paid" && <span>✓</span>}
          {amount} {token}
        </m.span>
      </div>
    </div>
  );
}
