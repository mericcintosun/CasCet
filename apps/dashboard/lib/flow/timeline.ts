/**
 * The script of the home page's payment flow diagram (components/pages/home/flow, section #how-it-works): one
 * paid tool call told as a list of timed cues, in three phases that match the three captions of home.how.
 *
 *   limits  You set the limits: the four rings on CasCet arm one by one.
 *   ask     Your agent calls a paid tool: the call travels to the tool, and the tool's price comes back to CasCet.
 *   check   CasCet checks, then pays: each ring checks the price. Paid: all four pass, the payment goes to the
 *           tool and lands on Casper. Blocked: the per-call ring says no, the call snaps back to the agent and
 *           nothing is paid.
 *
 * Pure data and functions: use-flow-run.ts plays the cues on a clock and renders frameAt(); the tests read them.
 * A pulse's arrival is timed from the same curve the Beam component moves along (EASE.inOut over `duration`),
 * so a node lights the moment the pulse's head reaches it.
 */
import { EASE } from "../motion/tokens";

export const FLOW_SCENARIOS = ["paid", "refused"] as const;
export type FlowScenario = (typeof FLOW_SCENARIOS)[number];

export const FLOW_PHASES = ["limits", "ask", "check"] as const;
export type FlowPhase = (typeof FLOW_PHASES)[number];

/** The four limits, in the order CasCet checks them (packages/client/src/policy.ts). */
export const FLOW_LIMITS = ["payTo", "asset", "perCall", "perSession"] as const;
export type FlowLimit = (typeof FLOW_LIMITS)[number];

/** The ring of the per-call limit: the one that blocks in the blocked scenario. */
export const PER_CALL_RING = FLOW_LIMITS.indexOf("perCall");

/** idle: not set yet. armed: set, waiting for a price. pass / fail: checked. skip: never checked (an earlier ring blocked). */
export type RingState = "idle" | "armed" | "pass" | "fail" | "skip";
/** idle: no call yet. asked: it named its price. paid: the payment came through and it answered. */
export type ToolState = "idle" | "asked" | "paid";
/** idle → waiting (its call is out) → answered (the tool's answer) or refused (blocked by its limits). */
export type AgentState = "idle" | "waiting" | "answered" | "refused";

export const FLOW_BEAM_IDS = ["request", "price", "payment", "settle", "error"] as const;
export type FlowBeamId = (typeof FLOW_BEAM_IDS)[number];

/** quiet: the call and the price (no money moves). signal: the payment. settle: on Casper. refuse: blocked. */
export type FlowBeamTone = "quiet" | "signal" | "settle" | "refuse";

export interface FlowBeamSpec {
  tone: FlowBeamTone;
  /** Seconds for the whole pass (the Beam's `duration`). */
  duration: number;
  /** Visible length of the pulse, as a share of its path (the Beam's `segment`). */
  segment: number;
  strokeWidth: number;
  /** The path stays lit once the pulse has arrived, so the end state still shows where the money went. */
  trail: boolean;
}

/** The five pulses. Each runs on the path of the same name in lib/flow/geometry.ts. */
export const FLOW_BEAMS: Readonly<Record<FlowBeamId, FlowBeamSpec>> = {
  request: { tone: "quiet", duration: 1.3, segment: 0.16, strokeWidth: 1.5, trail: false },
  price: { tone: "quiet", duration: 1.1, segment: 0.2, strokeWidth: 1.5, trail: false },
  payment: { tone: "signal", duration: 1.3, segment: 0.2, strokeWidth: 2.5, trail: true },
  settle: { tone: "settle", duration: 1, segment: 0.3, strokeWidth: 2, trail: true },
  error: { tone: "refuse", duration: 0.6, segment: 0.4, strokeWidth: 2.5, trail: true },
};

/** Milliseconds a finished run rests before the next one starts on its own. */
export const AUTO_REST_MS = 2400;

export type FlowCue =
  | { at: number; kind: "phase"; phase: FlowPhase }
  | { at: number; kind: "ring"; ring: number; state: RingState }
  /** A pulse sets off (the component mounts its Beam). */
  | { at: number; kind: "beam"; beam: FlowBeamId }
  /** A pulse has arrived: its path stays lit. */
  | { at: number; kind: "trail"; beam: FlowBeamId }
  | { at: number; kind: "tool"; state: ToolState }
  | { at: number; kind: "agent"; state: AgentState }
  | { at: number; kind: "ledger" }
  /** The run's outcome: the line under the canvas. */
  | { at: number; kind: "outcome"; outcome: FlowScenario }
  | { at: number; kind: "end" };

export interface FlowScript {
  scenario: FlowScenario;
  /** Sorted by `at` (ms from the start); cues with the same `at` apply in this order. The last one is "end". */
  cues: readonly FlowCue[];
  /** When the run ends (the "end" cue), in ms. */
  duration: number;
}

/** What the diagram shows at one moment: everything the cues so far have changed. */
export interface FlowFrame {
  phase: FlowPhase;
  rings: readonly RingState[];
  tool: ToolState;
  agent: AgentState;
  /** The payment has landed on Casper. */
  ledger: boolean;
  /** Paths that stay lit (FlowBeamSpec.trail), in the order they arrived. */
  trails: readonly FlowBeamId[];
  /** The line under the canvas: null until the run has an outcome. */
  outcome: FlowScenario | null;
}

export const START_FRAME: FlowFrame = {
  phase: "limits",
  rings: FLOW_LIMITS.map(() => "idle" as const),
  tool: "idle",
  agent: "idle",
  ledger: false,
  trails: [],
  outcome: null,
};

// ── The pulse's curve ─────────────────────────────────────────────────────

/** A CSS-style cubic-bezier easing (x1, y1, x2, y2), solved for x by bisection: the curve motion animates along. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  // One coordinate of the curve at parameter s, for control values a1 and a2 (end points 0 and 1).
  const at = (a1: number, a2: number, s: number) => ((1 - 3 * a2 + 3 * a1) * s + (3 * a2 - 6 * a1)) * s * s + 3 * a1 * s;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let s = x;
    for (let i = 0; i < 48; i++) {
      s = (lo + hi) / 2;
      if (at(x1, x2, s) < x) lo = s;
      else hi = s;
    }
    return at(y1, y2, s);
  };
}

/** The Beam's travel curve (EASE.inOut). */
export const travelEase = cubicBezier(...EASE.inOut);

/** The time (0..1 of the duration) at which an increasing easing first reaches `value`. */
export function progressFor(value: number, ease: (x: number) => number = travelEase): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < value) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * When the head of a Beam pulse reaches `fraction` of its path, as a share of the Beam's duration. The Beam moves
 * a dash of length `segment` from -segment to 1 along the eased curve, so its head is at (1 + segment) × ease(t).
 */
export function headArrival(fraction: number, segment: number): number {
  return progressFor(fraction / (1 + segment));
}

/** Milliseconds after it sets off at which beam `id`'s head reaches `fraction` of its path. */
export function beamArrivalMs(id: FlowBeamId, fraction = 1): number {
  const spec = FLOW_BEAMS[id];
  return Math.round(headArrival(fraction, spec.segment) * spec.duration * 1000);
}

// ── The scripts ───────────────────────────────────────────────────────────

/** Phase starts and the beats inside them, in ms. */
const ARM_FIRST = 160;
const ARM_STEP = 170;
const ASK_AT = 1250;
const PRICE_DELAY = 160;
const CHECK_DELAY = 280;
const RING_FIRST = 200;
const RING_STEP = 280;
const PAY_DELAY = 320;
const ERROR_DELAY = 420;
/** How long the outcome stays before the run ends. */
const PAID_HOLD = 1600;
const REFUSED_HOLD = 2000;

/** The cues of one run. */
export function flowScript(scenario: FlowScenario): FlowScript {
  const cues: FlowCue[] = [{ at: 0, kind: "phase", phase: "limits" }];
  FLOW_LIMITS.forEach((_, ring) => cues.push({ at: ARM_FIRST + ring * ARM_STEP, kind: "ring", ring, state: "armed" }));

  // ask: the call goes out to the tool, the tool names its price, the price comes back to CasCet.
  cues.push({ at: ASK_AT, kind: "phase", phase: "ask" }, { at: ASK_AT, kind: "agent", state: "waiting" }, { at: ASK_AT, kind: "beam", beam: "request" });
  const asked = ASK_AT + beamArrivalMs("request");
  cues.push({ at: asked, kind: "tool", state: "asked" });
  const priceAt = asked + PRICE_DELAY;
  cues.push({ at: priceAt, kind: "beam", beam: "price" });
  const priced = priceAt + beamArrivalMs("price");

  // check: the rings check the price one by one.
  const checkAt = priced + CHECK_DELAY;
  cues.push({ at: checkAt, kind: "phase", phase: "check" });
  const refusedAt = scenario === "refused" ? PER_CALL_RING : -1;
  let lastCheck = checkAt;
  FLOW_LIMITS.forEach((_, ring) => {
    if (refusedAt >= 0 && ring > refusedAt) {
      cues.push({ at: lastCheck, kind: "ring", ring, state: "skip" });
      return;
    }
    lastCheck = checkAt + RING_FIRST + ring * RING_STEP;
    cues.push({ at: lastCheck, kind: "ring", ring, state: ring === refusedAt ? "fail" : "pass" });
  });

  let outcomeAt: number;
  let endAt: number;
  if (scenario === "paid") {
    // The payment goes to the tool, which answers; from there it lands on Casper.
    const payAt = lastCheck + PAY_DELAY;
    cues.push({ at: payAt, kind: "beam", beam: "payment" });
    const atTool = payAt + beamArrivalMs("payment");
    cues.push({ at: atTool, kind: "tool", state: "paid" }, { at: atTool, kind: "trail", beam: "payment" }, { at: atTool, kind: "beam", beam: "settle" });
    const onLedger = atTool + beamArrivalMs("settle");
    cues.push({ at: onLedger, kind: "ledger" }, { at: onLedger, kind: "trail", beam: "settle" });
    outcomeAt = onLedger;
    cues.push({ at: outcomeAt, kind: "agent", state: "answered" });
    endAt = outcomeAt + PAID_HOLD;
  } else {
    // Blocked: the call snaps back to the agent; nothing leaves CasCet.
    const errorAt = lastCheck + ERROR_DELAY;
    cues.push({ at: errorAt, kind: "beam", beam: "error" });
    outcomeAt = errorAt + beamArrivalMs("error");
    cues.push({ at: outcomeAt, kind: "agent", state: "refused" }, { at: outcomeAt, kind: "trail", beam: "error" });
    endAt = outcomeAt + REFUSED_HOLD;
  }
  cues.push({ at: outcomeAt, kind: "outcome", outcome: scenario }, { at: endAt, kind: "end" });

  // Stable sort: cues at the same moment keep the order they were written in.
  const sorted = cues.map((cue, i) => ({ cue, i })).sort((a, b) => a.cue.at - b.cue.at || a.i - b.i).map(({ cue }) => cue);
  return { scenario, cues: sorted, duration: endAt };
}

/** The frame after one more cue. */
export function applyCue(frame: FlowFrame, cue: FlowCue): FlowFrame {
  switch (cue.kind) {
    case "phase":
      return { ...frame, phase: cue.phase };
    case "ring":
      return { ...frame, rings: frame.rings.map((state, i) => (i === cue.ring ? cue.state : state)) };
    case "trail":
      return frame.trails.includes(cue.beam) ? frame : { ...frame, trails: [...frame.trails, cue.beam] };
    case "tool":
      return { ...frame, tool: cue.state };
    case "agent":
      return { ...frame, agent: cue.state };
    case "ledger":
      return { ...frame, ledger: true };
    case "outcome":
      return { ...frame, outcome: cue.outcome };
    case "beam":
    case "end":
      return frame;
  }
}

/** The frame once cues 0..cursor have played (cursor -1: the start; cues.length - 1: the end state). */
export function frameAt(script: FlowScript, cursor: number): FlowFrame {
  let frame = START_FRAME;
  const last = Math.min(cursor, script.cues.length - 1);
  for (let i = 0; i <= last; i++) frame = applyCue(frame, script.cues[i]!);
  return frame;
}

/** The index of the cue that starts `phase`. */
export function phaseCueIndex(script: FlowScript, phase: FlowPhase): number {
  return script.cues.findIndex((cue) => cue.kind === "phase" && cue.phase === phase);
}

/**
 * The index of the last cue of `phase`: what a still diagram shows for that step (reduced motion). For the last
 * phase it is the end state.
 */
export function phaseEndIndex(script: FlowScript, phase: FlowPhase): number {
  const next = FLOW_PHASES[FLOW_PHASES.indexOf(phase) + 1];
  return next ? phaseCueIndex(script, next) - 1 : script.cues.length - 1;
}

/** Start and length (ms) of each phase, for the captions' progress. */
export function phaseSpans(script: FlowScript): Record<FlowPhase, { start: number; length: number }> {
  const starts = FLOW_PHASES.map((phase) => script.cues[phaseCueIndex(script, phase)]!.at);
  return Object.fromEntries(
    FLOW_PHASES.map((phase, i) => [phase, { start: starts[i]!, length: (starts[i + 1] ?? script.duration) - starts[i]! }]),
  ) as Record<FlowPhase, { start: number; length: number }>;
}

/** idle: nothing reached it. active: the call is there. paid / refused: how it ended for it. */
export type NodeState = "idle" | "active" | "paid" | "refused";

/** How each node of the diagram looks in a frame. */
export function nodeStates(frame: FlowFrame): Record<"agent" | "cascet" | "tool", NodeState> {
  const refused = frame.rings.includes("fail");
  return {
    agent: frame.agent === "answered" ? "paid" : frame.agent === "refused" ? "refused" : frame.agent === "waiting" ? "active" : "idle",
    cascet: refused ? "refused" : frame.rings.every((ring) => ring === "pass") ? "paid" : "active",
    tool: frame.tool === "paid" ? "paid" : frame.tool === "asked" ? "active" : "idle",
  };
}

/** The other scenario (the diagram alternates on its own until the visitor picks one). */
export function otherScenario(scenario: FlowScenario): FlowScenario {
  return scenario === "paid" ? "refused" : "paid";
}

/** Beams the run has set off between cue `from` (exclusive) and `cursor` (inclusive): the ones to render. */
export function beamsInFlight(script: FlowScript, from: number, cursor: number): FlowBeamId[] {
  const out: FlowBeamId[] = [];
  for (let i = Math.max(from + 1, 0); i <= Math.min(cursor, script.cues.length - 1); i++) {
    const cue = script.cues[i]!;
    if (cue.kind === "beam") out.push(cue.beam);
  }
  return out;
}
