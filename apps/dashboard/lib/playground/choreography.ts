/**
 * How a decided call moves along the playground's track (components/pages/home/playground/payment-track.tsx),
 * as data: the payment travels from the agent to the bridge, the bridge checks its four gates in order, and the
 * payment either goes on to the tool (paid) or stops at the refusing gate and snaps back to the agent. The track
 * plays these steps with the motion tokens; reduced motion skips them and shows where they end.
 */
import { DURATION } from "../motion/tokens";
import type { GateMark } from "./session";

export type FlightStep =
  /** The payment travels one leg: "in" from the agent to the bridge, "out" from the bridge to the tool. */
  | { kind: "travel"; leg: "in" | "out" }
  /** The bridge checks gate `index` (or passes through it unchecked when it is "off"). */
  | { kind: "gate"; index: number; mark: GateMark }
  /** The refusing gate holds the payment, then it snaps back to the agent. */
  | { kind: "refuse" }
  /** The payment reaches the tool: paid. */
  | { kind: "arrive" };

/**
 * Seconds. A leg is quicker than the flow diagram's hop (DURATION.travel): the visitor fires call after call.
 * snapBack is how long the snapBack spring of lib/motion/tokens.ts takes to settle, near enough.
 */
export const FLIGHT = {
  leg: DURATION.long,
  gate: 0.16,
  skip: 0.06,
  hold: DURATION.short,
  snapBack: DURATION.long,
} as const;

/** The steps of a call whose gates ended as `trace` (gateTrace of session.ts). */
export function flightSteps(trace: readonly GateMark[]): FlightStep[] {
  const steps: FlightStep[] = [{ kind: "travel", leg: "in" }];
  for (const [index, mark] of trace.entries()) {
    if (mark === "idle") break; // never reached: an earlier gate refused (that gate already returned below)
    steps.push({ kind: "gate", index, mark });
    if (mark === "refuse") return [...steps, { kind: "refuse" }];
  }
  return [...steps, { kind: "travel", leg: "out" }, { kind: "arrive" }];
}

/** How long one step plays, in seconds. */
export function stepSeconds(step: FlightStep): number {
  switch (step.kind) {
    case "travel":
      return FLIGHT.leg;
    case "gate":
      return step.mark === "off" ? FLIGHT.skip : FLIGHT.gate;
    case "refuse":
      return FLIGHT.hold + FLIGHT.snapBack;
    case "arrive":
      return 0;
  }
}

/** How long a whole flight plays, in seconds. */
export function flightSeconds(steps: readonly FlightStep[]): number {
  return steps.reduce((sum, step) => sum + stepSeconds(step), 0);
}
