"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { animate, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { Check } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { DURATION, EASE, SPRING } from "@/lib/motion/tokens";
import { FLIGHT, stepSeconds, type FlightStep } from "@/lib/playground/choreography";
import type { GateMark } from "@/lib/playground/session";
import { cn } from "@/lib/utils";
import { GateRing } from "./gate-ring";

type Tone = "signal" | "refuse";
type Outcome = "paid" | "refused" | null;

export interface PaymentTrackProps {
  labels: { agent: string; tool: string };
  /** The four gates as they look now (the travelling call reveals them one by one). */
  marks: readonly GateMark[];
  /** The call on the track: its tool in plain words and a "Data tools · 5.85 WCSPR" line; null before the first call. */
  call: { tool: string; detail: string } | null;
  /** How the call on the track ended, once it rests there; null while it travels or when there is none. */
  outcome: Outcome;
  /** The call travelling now (its seq and its steps of lib/playground/choreography.ts), or null. */
  flight: { seq: number; steps: readonly FlightStep[] } | null;
  /** Reduced motion: no travel, the end state at once. */
  reduce: boolean;
  /** The bridge checks gate `index` now. */
  onGate: (index: number) => void;
  /** The flight `seq` reached its end. */
  onLanded: (seq: number) => void;
  className?: string;
}

/**
 * The path of a payment, always on the dark stage: your agent → the CasCet bridge (its four gates, one ring per
 * limit) → the paid tool. A call travels in lime, the bridge lights its gates in the order it checks them, and
 * the payment either reaches the tool (a check, the line stays lit) or stops at the refusing gate, turns amber
 * and snaps back to the agent. Only transforms, opacity and colors animate. Decorative for assistive tech: the
 * session log announces every outcome in words.
 */
export function PaymentTrack({ labels, marks, call, outcome, flight, reduce, onGate, onLanded, className }: PaymentTrackProps) {
  const legIn = useMotionValue(0);
  const legOut = useMotionValue(0);
  const [moving, setMoving] = React.useState<"in" | "out" | null>(null);
  const [tone, setTone] = React.useState<Tone>("signal");
  const [arrived, setArrived] = React.useState(false);
  const [bounced, setBounced] = React.useState(false);

  // The latest callbacks, so a new render never restarts a flight that is playing.
  const handlers = React.useRef({ onGate, onLanded });
  handlers.current = { onGate, onLanded };

  const seq = flight?.seq ?? null;
  const steps = flight?.steps;

  // Play a flight: each step of the choreography in turn; a newer flight or unmounting stops it where it is.
  React.useEffect(() => {
    if (seq === null || !steps || reduce) return;
    let alive = true;
    const stops: (() => void)[] = [];
    const play = <T extends { stop: () => void }>(controls: T): T => {
      stops.push(() => controls.stop());
      return controls;
    };
    const wait = (seconds: number) => {
      return new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, seconds * 1000);
        stops.push(() => window.clearTimeout(timer));
      });
    };

    void (async () => {
      legIn.set(0);
      legOut.set(0);
      setTone("signal");
      setArrived(false);
      setBounced(false);
      for (const step of steps) {
        if (!alive) return;
        if (step.kind === "travel") {
          setMoving(step.leg);
          await play(animate(step.leg === "in" ? legIn : legOut, 1, { duration: FLIGHT.leg, ease: EASE.inOut }));
          if (alive) setMoving(null);
        } else if (step.kind === "gate") {
          handlers.current.onGate(step.index);
          await wait(stepSeconds(step));
        } else if (step.kind === "refuse") {
          setTone("refuse");
          await wait(FLIGHT.hold);
          if (!alive) return;
          setMoving("in");
          await play(animate(legIn, 0, SPRING.snapBack));
          if (!alive) return;
          setMoving(null);
          setBounced(true);
        } else {
          setArrived(true);
        }
      }
      if (alive) handlers.current.onLanded(seq);
    })();

    return () => {
      alive = false;
      for (const stop of stops) stop();
    };
  }, [seq, steps, reduce, legIn, legOut]);

  // At rest (no flight, or reduced motion): show where the call on the track ended.
  const resting = seq === null || reduce;
  React.useEffect(() => {
    if (!resting) return;
    const target = outcome === "paid" ? 1 : 0;
    setMoving(null);
    setTone(outcome === "refused" ? "refuse" : "signal");
    setArrived(outcome === "paid");
    setBounced(outcome === "refused");
    if (reduce) {
      legIn.set(target);
      legOut.set(target);
      return;
    }
    const a = animate(legIn, target, { duration: DURATION.base, ease: EASE.standard });
    const b = animate(legOut, target, { duration: DURATION.base, ease: EASE.standard });
    return () => {
      a.stop();
      b.stop();
    };
  }, [resting, outcome, reduce, legIn, legOut]);

  const paid = arrived || (resting && outcome === "paid");
  return (
    <div aria-hidden className={cn("relative select-none overflow-hidden", className)}>
      <div className="flex items-center px-5 pb-[3.75rem] pt-12 sm:px-7">
        <Endpoint side="start" label={labels.agent} warn={bounced} pulse={bounced ? `bounce-${seq ?? "rest"}` : null} />
        <Leg progress={legIn} tone={tone} head={moving === "in"} backward={tone === "refuse"} />
        <Bridge label="CasCet" marks={marks} lit={paid} />
        <Leg progress={legOut} tone="signal" head={moving === "out"} backward={false} />
        <Endpoint
          side="end"
          label={call?.tool ?? labels.tool}
          detail={call?.detail}
          strong={call !== null}
          paid={paid}
          pulse={paid && !reduce ? `paid-${seq ?? "rest"}` : null}
        />
      </div>
    </div>
  );
}

/** One leg of the path: a hairline that fills behind the payment, and the payment itself, a small comet. */
function Leg({ progress, tone, head, backward }: { progress: MotionValue<number>; tone: Tone; head: boolean; backward: boolean }) {
  const fill = useTransform(progress, (v) => Math.min(Math.max(v, 0), 1));
  const x = useTransform(progress, (v) => `${v * 100}%`);
  const color = tone === "refuse" ? "bg-warning" : "bg-primary";
  return (
    <div className="relative h-px min-w-6 flex-1 bg-stage-border">
      <m.div className={cn("absolute inset-0 origin-left opacity-80", color)} style={{ scaleX: fill }} />
      {/* A wrapper as wide as the leg, moved by the progress: its left edge is where the payment is. */}
      <m.div className="absolute inset-0" style={{ x }}>
        <span
          className={cn(
            "absolute top-1/2 h-[2px] w-12 -translate-y-1/2 rounded-full transition-opacity duration-micro",
            backward ? "left-0 bg-gradient-to-l from-transparent to-warning" : "right-full bg-gradient-to-r from-transparent to-primary",
            head ? "opacity-100" : "opacity-0",
          )}
        />
        <span
          className={cn(
            "absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-micro",
            tone === "refuse" ? "bg-warning shadow-[0_0_14px_3px_hsl(var(--warning)/0.6)]" : "bg-primary shadow-[0_0_14px_3px_hsl(var(--primary)/0.6)]",
            head ? "opacity-100" : "opacity-0",
          )}
        />
      </m.div>
    </div>
  );
}

/** The bridge: the CasCet mark and name above four rings the path runs through, one per limit, in check order. */
function Bridge({ label, marks, lit }: { label: string; marks: readonly GateMark[]; lit: boolean }) {
  return (
    <div className="relative z-10 shrink-0">
      <span className="absolute bottom-full left-1/2 mb-3.5 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-stage-foreground">
        <LogoMark className="h-3.5 w-3.5 text-primary" />
        {label}
      </span>
      <div className="relative flex items-center gap-2.5 px-1.5">
        <span className="absolute inset-x-0 top-1/2 h-px bg-stage-border" />
        <span className={cn("absolute inset-x-0 top-1/2 h-px bg-primary transition-opacity duration-base", lit ? "opacity-80" : "opacity-0")} />
        {/* positioned, so the rings paint over the hairline that runs through them */}
        {marks.map((mark, i) => (
          <GateRing key={i} mark={mark} className="relative" />
        ))}
      </div>
    </div>
  );
}

interface EndpointProps {
  side: "start" | "end";
  label: string;
  /** A second caption line (the seller and the price of the call on the track). */
  detail?: string;
  /** Write the label bright (the tool of the call on the track). */
  strong?: boolean;
  paid?: boolean;
  warn?: boolean;
  /** A key that, when it changes, sends one ring out from the node (paid or bounced back). */
  pulse: string | null;
}

/** An end of the path, the agent or the tool, with its caption under it. */
function Endpoint({ side, label, detail, strong = false, paid = false, warn = false, pulse }: EndpointProps) {
  return (
    <div className="relative z-10 shrink-0">
      <span
        className={cn(
          "relative flex h-7 w-7 items-center justify-center rounded-full border bg-stage transition-colors duration-short",
          paid ? "border-primary text-primary" : warn ? "border-warning" : "border-stage-border",
        )}
      >
        {paid ? (
          <m.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING.snappy}>
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </m.span>
        ) : (
          <span className={cn("h-2 w-2 rounded-full transition-colors duration-short", warn ? "bg-warning" : side === "start" ? "bg-stage-foreground/80" : "bg-stage-muted/60")} />
        )}
        {pulse && (
          <m.span
            key={pulse}
            className={cn("absolute inset-0 rounded-full border", paid ? "border-primary" : "border-warning")}
            initial={{ scale: 1, opacity: 0.8 }}
            animate={{ scale: 2.4, opacity: 0 }}
            transition={{ duration: DURATION.long, ease: EASE.out }}
          />
        )}
      </span>
      <span className={cn("absolute top-full mt-2.5 block", side === "start" ? "left-0 text-left" : "right-0 text-right")}>
        <span className={cn("block whitespace-nowrap", strong ? "text-xs font-medium text-stage-foreground" : "text-xs text-stage-muted")}>
          {label}
        </span>
        {detail && <span className="mt-0.5 block whitespace-nowrap text-[11px] text-stage-muted">{detail}</span>}
      </span>
    </div>
  );
}
