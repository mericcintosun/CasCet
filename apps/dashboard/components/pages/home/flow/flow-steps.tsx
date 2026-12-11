"use client";

import * as React from "react";
import { rich } from "@/components/i18n/rich";
import { renderTerm } from "@/components/shared/render-term";
import { FLOW_PHASES, type FlowPhase } from "@/lib/flow/timeline";
import { cn } from "@/lib/utils";

export interface FlowStep {
  title: string;
  /** A dictionary string: may hold <em>, <strong>, <code> and <term> markup. */
  body: string;
}

export interface FlowStepsProps {
  /** The three captions, in phase order (limits, ask, check). */
  steps: readonly FlowStep[];
  phase: FlowPhase;
  /** Milliseconds each phase lasts in the current run, for the progress line. */
  spans: Readonly<Record<FlowPhase, { length: number }>>;
  /** Key of the run: the progress line restarts with it. */
  run: number;
  /** The clock is moving (the progress line moves with it, and waits when it waits). */
  running: boolean;
  /** A run is under way: the current step's line fills; otherwise it shows full. */
  playing: boolean;
  onSeek: (phase: FlowPhase) => void;
  label: string;
  className?: string;
}

const BODY_RENDERERS = {
  em: (s: string) => <span className="text-foreground">{s}</span>,
  strong: (s: string) => <strong className="font-medium text-foreground">{s}</strong>,
  code: (s: string) => (
    <code lang="en" className="font-mono text-[0.92em]">
      {s}
    </code>
  ),
  term: renderTerm,
};

/**
 * The three numbered steps beside the diagram, synced with it: the current one is bright, with a lime line (the
 * contrast-safe lime in the light theme) that fills as its phase plays; a click plays the diagram from that step. The texts of all three share one slot under the list
 * (the current one shows), so the column keeps its height as the steps change. Each step's button is described by
 * its text, so a screen reader hears it on focus.
 */
export function FlowSteps({ steps, phase, spans, run, running, playing, onSeek, label, className }: FlowStepsProps) {
  const id = React.useId();
  return (
    <div className={className}>
      <ol aria-label={label} className="border-l border-border">
        {steps.map((step, i) => {
          const stepPhase = FLOW_PHASES[i]!;
          const current = stepPhase === phase;
          return (
            <li key={stepPhase} className="relative">
              <ProgressLine current={current} duration={spans[stepPhase].length} run={run} running={running} playing={playing} />
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                aria-describedby={`${id}-${i}`}
                onClick={() => onSeek(stepPhase)}
                className="group -ml-px grid w-full grid-cols-[1.5rem_1fr] items-baseline rounded-r-md py-3.5 pl-5 pr-2 text-left transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <span aria-hidden className={cn("font-mono text-[13px] tabular-nums transition-colors duration-base", current ? "text-primary" : "text-muted-foreground")}>
                  {i + 1}
                </span>
                <span
                  className={cn(
                    "text-balance text-[17px] font-semibold leading-snug tracking-tight transition-colors duration-base",
                    current ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {step.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 grid pl-11">
        {steps.map((step, i) => {
          const current = FLOW_PHASES[i] === phase;
          return (
            <p
              key={i}
              id={`${id}-${i}`}
              className={cn(
                "max-w-[60ch] text-pretty text-[15px] leading-relaxed text-muted-foreground transition-[opacity,transform] duration-base ease-out-expo motion-reduce:transition-none [grid-area:1/1]",
                current ? "translate-y-0 opacity-100" : "invisible translate-y-1 opacity-0",
              )}
            >
              {rich(step.body, BODY_RENDERERS)}
            </p>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The lime line on the current step's edge. While a run plays it fills over the phase's length (Web Animations,
 * so it pauses and resumes with the clock); otherwise it shows full.
 */
function ProgressLine({ current, duration, run, running, playing }: { current: boolean; duration: number; run: number; running: boolean; playing: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const animation = React.useRef<Animation | null>(null);
  const fill = current && playing;

  React.useEffect(() => {
    const el = ref.current;
    if (!fill || !el || typeof el.animate !== "function" || duration <= 0) return;
    const anim = el.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration, easing: "linear", fill: "both" });
    animation.current = anim;
    return () => {
      anim.cancel();
      animation.current = null;
    };
  }, [fill, duration, run]);

  React.useEffect(() => {
    const anim = animation.current;
    if (!anim) return;
    if (running) anim.play();
    else anim.pause();
  }, [running, fill, run]);

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn("absolute -left-px top-0 h-full w-0.5 origin-top bg-current text-primary transition-opacity duration-base", current ? "opacity-100" : "opacity-0")}
    />
  );
}
