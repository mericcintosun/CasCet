"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { Beam, BeamTrack, type BeamTone } from "@/components/motion/beam";
import { HoverPopover } from "@/components/shared/hover-popover";
import { EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

/**
 * When a scene plays. "done": its end state, still (the server HTML, reduced motion, a panel shown without a cue).
 * "idle": nothing has happened yet (its terminal is about to type). A number: play from the start; a new number
 * replays it.
 */
export type SceneCue = "done" | "idle" | number;

/** idle: a quiet outline. signal: lime (paid, on its way). settle: teal (settled on Casper). */
export type NodeTone = "idle" | "signal" | "settle";

const NODE_TONE: Record<NodeTone, string> = {
  idle: "border-border text-stage-muted",
  signal: "border-primary/70 text-primary shadow-[0_0_28px_-6px_hsl(var(--primary)/0.7)]",
  settle: "border-flow/70 text-flow shadow-[0_0_28px_-6px_hsl(var(--flow)/0.7)]",
};

const RING_TONE: Record<Exclude<NodeTone, "idle">, string> = { signal: "border-primary", settle: "border-flow" };

export interface SceneNodeProps {
  /** A glyph that says what the node is (an agent, the gateway's mark, a server, a key). */
  glyph: React.ReactNode;
  label: string;
  /** One or two sentences, on hover, tap or Enter. Without a note the node is plain text. */
  note?: string;
  tone?: NodeTone;
  /** Change it to send one ring out of the node: a payment arriving. */
  arrival?: number;
  className?: string;
}

/** One actor of a scene: a round glyph and its name, explained on demand (HoverPopover). */
export function SceneNode({ glyph, label, note, tone = "idle", arrival = 0, className }: SceneNodeProps) {
  const face = (
    <span className="flex flex-col items-center gap-2.5">
      <span
        className={cn(
          "relative grid h-12 w-12 place-items-center rounded-full border bg-stage transition-[color,border-color,box-shadow] duration-base ease-out-expo [&>svg]:h-5 [&>svg]:w-5",
          NODE_TONE[tone],
        )}
      >
        {arrival > 0 && tone !== "idle" && (
          <m.span
            key={arrival}
            aria-hidden
            className={cn("absolute inset-0 rounded-full border", RING_TONE[tone])}
            initial={{ scale: 1, opacity: 0.7 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: 0.9, ease: EASE.out }}
          />
        )}
        {glyph}
      </span>
      <span className="max-w-[6.5rem] text-balance text-center text-xs font-medium leading-snug text-stage-foreground sm:max-w-[9rem]">{label}</span>
    </span>
  );
  if (!note) return <div className={cn("px-1.5 py-1", className)}>{face}</div>;
  return (
    <div className={className}>
      <HoverPopover
        trigger={face}
        triggerClassName="rounded-xl px-1.5 py-1 transition-transform duration-micro ease-out-expo hover:-translate-y-0.5 active:scale-[0.98]"
        contentClassName="text-sm"
      >
        <p className="font-medium text-foreground">{label}</p>
        <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{note}</p>
      </HoverPopover>
    </div>
  );
}

const LINE = "M0 8 H100";

export interface SceneHopProps {
  /** What travels on this hop, above the line from sm (the scene's figcaption says it for screen readers). */
  label: string;
  /** A pulse is on its way. */
  travelling: boolean;
  /** The hop has been made: the line stays lit. */
  done: boolean;
  tone?: BeamTone;
  /** A new value sends a new pulse. */
  runKey?: number;
  onArrive?: () => void;
  className?: string;
}

/**
 * The line between two nodes: a dashed hairline before the hop, a pulse travelling along it (Beam), a lit line once
 * it is done. It stretches with the space between the nodes and sits at the height of their glyphs.
 */
export function SceneHop({ label, travelling, done, tone = "signal", runKey, onArrive, className }: SceneHopProps) {
  const lit = tone === "settle" ? "text-flow/60" : "text-primary/60";
  return (
    // mt-5: the line (y 8 of 16) meets the centre of the 48 px glyphs below the nodes' 4 px padding.
    <div className={cn("relative mt-5 min-w-[1.75rem] flex-1 self-start", className)}>
      <span
        aria-hidden
        className={cn(
          "absolute -top-1.5 left-1/2 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap text-[11px] transition-colors duration-base sm:block",
          done || travelling ? "text-stage-foreground/80" : "text-stage-muted",
        )}
      >
        {label}
      </span>
      <svg aria-hidden viewBox="0 0 100 16" preserveAspectRatio="none" className="h-4 w-full overflow-visible">
        <BeamTrack d={LINE} dashed={!done} className={done ? lit : "text-border"} />
        {travelling && <Beam d={LINE} mode="once" tone={tone} runKey={runKey} segment={0.35} duration={1} onDone={onArrive} />}
      </svg>
    </div>
  );
}

export interface StagePanelProps {
  /** What the scene shows, in one sentence: the figure's caption for screen readers. */
  label: string;
  /** The scene (nodes and hops, rows, a chart). */
  children: React.ReactNode;
  /** The panel's lower part: a terminal, a config, a chart. */
  footer?: React.ReactNode;
  className?: string;
}

/**
 * The always-dark stage of one step: a dotted hairline grid fading out toward the edges, the scene as a figure, and
 * a footer under a hairline. `dark` makes every token inside resolve to its dark value in both themes.
 */
export function StagePanel({ label, children, footer, className }: StagePanelProps) {
  return (
    <div className={cn("dark stage relative isolate overflow-hidden rounded-2xl ring-1 ring-border", className)}>
      <div aria-hidden className="hairline-grid edge-fade-radial absolute inset-x-0 top-0 -z-10 h-72 opacity-80" />
      <figure className="relative flex min-h-[10rem] flex-col justify-center px-4 py-8 sm:px-8 lg:min-h-[13rem]">
        {children}
        <figcaption className="sr-only">{label}</figcaption>
      </figure>
      {footer && <div className="relative border-t border-border bg-black/25 p-4 sm:p-5">{footer}</div>}
    </div>
  );
}

/** Rows that enter one after another when a scene plays, and stand still otherwise. */
export function SceneRow({ play, index, className, children }: { play: boolean; index: number; className?: string; children: React.ReactNode }) {
  return (
    <m.li
      className={className}
      initial={play ? { opacity: 0, x: -8 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, ease: EASE.out, delay: play ? 0.08 + index * 0.12 : 0 }}
    >
      {children}
    </m.li>
  );
}
