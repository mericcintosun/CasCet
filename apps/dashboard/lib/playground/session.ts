/**
 * The limits playground's session (components/pages/home/playground): the visitor's four limits, the calls a
 * simulated agent makes against them, and what the instrument shows for each call (the checks it passed, what is
 * left of the session budget). Pure data and functions: the React hook stores what these return, and
 * session.test.ts plays whole sessions through them.
 *
 * Decisions come from authorizeCall (policy-sim.ts), the mirror of the real spending policy. Nothing in this file
 * pays, signs or shows a real account.
 */
import { authorizeCall, type SimCall, type SimDecision, type SimLimitId, type SimSpent } from "./policy-sim";
import {
  PLAYGROUND_DEFAULTS,
  SIM_SELLERS,
  SIM_SELLER_IDS,
  SIM_TOKENS,
  SIM_TOKEN_IDS,
  isCents,
  simLimits,
  type PlaygroundCall,
  type PlaygroundControls,
  type SimTokenId,
} from "./scenario";

/** The four limits in the order CasCet checks them, keyed as the dictionaries key them. */
export const LIMIT_IDS = ["payTo", "assets", "perCall", "perSession"] as const;
export type LimitId = (typeof LIMIT_IDS)[number];

const FROM_SIM: Readonly<Record<SimLimitId, LimitId>> = {
  payTo: "payTo",
  asset: "assets",
  perCall: "perCall",
  session: "perSession",
};

/** The playground's name of the limit the simulator reports ("asset" → "assets", "session" → "perSession"). */
export function limitOf(id: SimLimitId): LimitId {
  return FROM_SIM[id];
}

/** The budget sliders, in cents. The per-call range covers every sample price; the starting budgets sit on a step. */
export const BUDGET_RANGES: Readonly<Record<"perCall" | "perSession", { min: number; max: number; step: number }>> = {
  perCall: { min: 1, max: 15, step: 1 },
  perSession: { min: 1, max: 30, step: 1 },
};

/** The starting limits, as a fresh copy. */
export function initialControls(): PlaygroundControls {
  return { ...PLAYGROUND_DEFAULTS, payTo: [...PLAYGROUND_DEFAULTS.payTo], assets: [...PLAYGROUND_DEFAULTS.assets] };
}

/** Choose the sellers or tokens of a list; unknown values are dropped and the list keeps the page's order. */
export function setAllowed(controls: PlaygroundControls, id: "payTo" | "assets", values: readonly string[]): PlaygroundControls {
  const known: readonly string[] = id === "payTo" ? SIM_SELLER_IDS : SIM_TOKEN_IDS;
  const ids = known.filter((value) => values.includes(value));
  const current: readonly string[] = controls[id];
  if (ids.length === current.length && ids.every((value, i) => value === current[i])) return controls;
  return { ...controls, [id]: ids } as PlaygroundControls;
}

/** Set a budget in cents. Anything but a whole number above zero is ignored, like an unchanged value. */
export function setBudget(controls: PlaygroundControls, id: "perCall" | "perSession", cents: number): PlaygroundControls {
  if (controls[id] === cents || !isCents(cents)) return controls;
  return { ...controls, [id]: cents };
}

/** True when the controls hold exactly the starting limits. */
export function isInitial(controls: PlaygroundControls): boolean {
  const start = PLAYGROUND_DEFAULTS;
  const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));
  return (
    sameIds(controls.payTo, start.payTo) &&
    sameIds(controls.assets, start.assets) &&
    controls.perCall === start.perCall &&
    controls.perSession === start.perSession
  );
}

/** The payment a sample call asks for (the fields the four limits read). */
export function simCallOf(call: PlaygroundCall): SimCall {
  return { payTo: SIM_SELLERS[call.sellerId].payTo, asset: SIM_TOKENS[call.tokenId].hash, amountRaw: String(call.cents) };
}

/** How one of the four checks looks: idle (not reached), pass (checked and passed) or refuse (it blocked the call). */
export type GateMark = "idle" | "pass" | "refuse";

/** The four checks before a call. In LIMIT_IDS order. */
export const RESTING_GATES: readonly GateMark[] = LIMIT_IDS.map(() => "idle");

/** The four checks once `decision` was made: those before the blocking one passed, the ones after it were never reached. */
export function gateTrace(decision: SimDecision): GateMark[] {
  const refusedAt = decision.ok ? LIMIT_IDS.length : LIMIT_IDS.indexOf(limitOf(decision.limit));
  return LIMIT_IDS.map((_, i) => (i < refusedAt ? "pass" : i === refusedAt ? "refuse" : "idle"));
}

/** One decided call of the session log. */
export interface LogEntry {
  /** Increases with every call of the page visit (a stable React key, also after "Start over"). */
  seq: number;
  call: PlaygroundCall;
  decision: SimDecision;
  /** The checks as the call left them (gateTrace). */
  trace: GateMark[];
  /** The controls' version the call was made under: the instrument clears its marks once the limits change. */
  version: number;
}

export interface SessionState {
  /** Cents paid this session, per token hash (counted when a call lands). */
  spent: SimSpent;
  /** Decided calls, newest first, at most MAX_LOG. */
  entries: readonly LogEntry[];
  /** The last seq handed out. */
  seq: number;
  /** A decided call still travelling on the track; its spending counts once it lands. */
  flight: { entry: LogEntry; spent: SimSpent } | null;
}

/** How many decided calls the log keeps. */
export const MAX_LOG = 12;

export const EMPTY_SESSION: SessionState = { spent: {}, entries: [], seq: 0, flight: null };

export type SessionAction =
  /** The agent calls a tool: decide now; `instant` (reduced motion) lands it at once, else it travels first. */
  | { type: "fire"; call: PlaygroundCall; controls: PlaygroundControls; version: number; instant: boolean }
  /** The track finished playing call `seq`. A late signal for an older call is ignored. */
  | { type: "land"; seq: number }
  /** Start over: nothing spent, an empty log. */
  | { type: "newSession" };

/** Counts the travelling call: its spending and its log entry. */
function settle(state: SessionState): SessionState {
  if (!state.flight) return state;
  return {
    ...state,
    spent: state.flight.spent,
    entries: [state.flight.entry, ...state.entries].slice(0, MAX_LOG),
    flight: null,
  };
}

/**
 * The session's reducer. A call fired while another one is still travelling first settles that one, so every
 * decision sees the spending of every call before it, in the order the visitor made them.
 */
export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case "fire": {
      const before = settle(state);
      const { decision, spent } = authorizeCall(simLimits(action.controls), simCallOf(action.call), before.spent);
      const entry: LogEntry = { seq: before.seq + 1, call: action.call, decision, trace: gateTrace(decision), version: action.version };
      const next: SessionState = { ...before, seq: entry.seq, flight: { entry, spent } };
      return action.instant ? settle(next) : next;
    }
    case "land":
      return state.flight?.entry.seq === action.seq ? settle(state) : state;
    case "newSession":
      return { ...EMPTY_SESSION, seq: state.seq };
  }
}

/** The call the instrument shows: the one travelling, else the newest decided one. */
export function latestEntry(state: SessionState): LogEntry | null {
  return state.flight?.entry ?? state.entries[0] ?? null;
}

/** The newest outcome of each sample call this session, by call id (decided calls only, not the travelling one). */
export function lastOutcomes(state: SessionState): Readonly<Record<string, "paid" | "refused">> {
  const outcomes: Record<string, "paid" | "refused"> = {};
  for (const entry of [...state.entries].reverse()) outcomes[entry.call.id] = entry.decision.ok ? "paid" : "refused";
  return outcomes;
}

/** One token's line of the session budget, in cents. */
export interface BudgetRow {
  tokenId: SimTokenId;
  /** The session limit (the same for every token). */
  cap: number;
  spent: number;
  /** What is left under the limit, never below zero. */
  left: number;
  /** left / cap, 0..1. */
  share: number;
  /** A quarter of the limit or less is left: the meter turns amber. */
  low: boolean;
}

/**
 * What is left of the session budget. The limit counts each token on its own, so there is one row per token the
 * visitor allows or has already paid in: one row with the starting limits.
 */
export function budgetRows(controls: PlaygroundControls, spent: SimSpent): BudgetRow[] {
  const cap = controls.perSession;
  const used = (tokenId: SimTokenId) => Number(spent[SIM_TOKENS[tokenId].hash] ?? "0");
  const shown = SIM_TOKEN_IDS.filter((tokenId) => controls.assets.includes(tokenId) || used(tokenId) > 0);
  return (shown.length > 0 ? shown : SIM_TOKEN_IDS.slice(0, 1)).map((tokenId) => {
    const left = Math.max(cap - used(tokenId), 0);
    const share = left / cap;
    return { tokenId, cap, spent: used(tokenId), left, share, low: share <= 0.25 };
  });
}
