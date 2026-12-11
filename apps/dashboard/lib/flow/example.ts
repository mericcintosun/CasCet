/**
 * The numbers of the flow diagram's example call, taken from the homepage's worked example (lib/home-content.ts),
 * so the diagram, the refusal line under it (refusalOutput() in lib/home-view.ts) and the "Try it" steps tell one
 * story: get_cspr_market_data asks 5.85 WCSPR; with the hero card's limits (12 per call, 60 per session) the
 * bridge pays, with the /connect preset's per-call limit of 1 it refuses. Server side only: flow-diagram.tsx
 * reads flowExample() and hands the plain numbers to the client, so lib/home-content stays out of the browser
 * (the client formats them with lib/flow/readout.ts).
 */
import { EXAMPLE_LIMITS, EXAMPLE_TOOL, PRESET_PER_CALL } from "../home-content";
import type { FlowScenario } from "./timeline";

export interface FlowExample {
  /** The paid tool, program text (lang="en"). */
  tool: string;
  /** Its price per call, in whole tokens. */
  price: number;
  /** The token it is paid in. */
  token: string;
  /** The per-call and per-session limits of each scenario, in whole tokens. */
  limits: Readonly<Record<FlowScenario, { perCall: number; perSession: number }>>;
}

export function flowExample(): FlowExample {
  const perSession = Number(EXAMPLE_LIMITS.perSession);
  return {
    tool: EXAMPLE_TOOL.id,
    price: Number(EXAMPLE_TOOL.price),
    token: "WCSPR",
    limits: {
      paid: { perCall: Number(EXAMPLE_LIMITS.perCall), perSession },
      refused: { perCall: Number(PRESET_PER_CALL), perSession },
    },
  };
}
