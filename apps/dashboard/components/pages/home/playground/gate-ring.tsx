"use client";

import * as m from "motion/react-m";
import { DURATION, EASE } from "@/lib/motion/tokens";
import type { GateMark } from "@/lib/playground/session";
import { cn } from "@/lib/utils";

/** text-* resolves to the contrast-safe twin of each accent, so border-current stays visible on the light card. */
const MARK: Record<GateMark, string> = {
  idle: "border-muted-foreground/40",
  off: "border-dashed border-muted-foreground/40",
  pass: "border-current bg-primary/15 text-primary shadow-[0_0_14px_-2px_hsl(var(--primary)/0.7)]",
  refuse: "border-current bg-warning/20 text-warning shadow-[0_0_14px_-2px_hsl(var(--warning)/0.75)]",
};

const SIZE = {
  md: "h-8 w-3.5 border-2",
  sm: "h-[1.125rem] w-2 border-[1.5px]",
} as const;

/** The rings lean like the rings of the art, seen at an angle: upright they read as zeros. */
const TILT = 18;

/**
 * One gate of the bridge, drawn as a ring a payment passes through (the rings of media/sections/limits.webp):
 * waiting, open (switched off), passed (lime) or refused (amber). It pops once when it lights up. Decorative:
 * the session log says the same in words.
 */
export function GateRing({ mark, size = "md", className }: { mark: GateMark; size?: keyof typeof SIZE; className?: string }) {
  const lit = mark === "pass" || mark === "refuse";
  return (
    <m.span
      // A new mark is a new element: a gate that lights up pops from its resting size.
      key={mark}
      aria-hidden
      style={{ rotate: TILT }}
      initial={lit ? { scale: 1 } : false}
      animate={lit ? { scale: [1, 1.22, 1] } : { scale: 1 }}
      transition={{ duration: DURATION.base, ease: EASE.out }}
      className={cn("block shrink-0 rounded-[50%] transition-colors duration-short", SIZE[size], MARK[mark], className)}
    />
  );
}
