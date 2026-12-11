/**
 * The limits playground's session (components/pages/home/playground): the visitor's controls turned into the
 * bridge's four limits, the calls a simulated agent makes against them, and what the instrument shows for each
 * call (the gates it passed, the budget left per token). Pure data and functions: the React hook stores what
 * these return, and session.test.ts plays whole sessions through them.
 *
 * Decisions come from authorizeCall (policy-sim.ts), the mirror of the bridge's SpendPolicy, so a refusal here
 * carries the bridge's own words. Nothing in this file pays, signs or shows a real account.
 */
import {
  authorizeCall,
  type SimCall,
  type SimDecision,
  type SimLimitId,
  type SimLimits,
  type SimSpent,
} from "./policy-sim";
import {
  SIM_SELLERS,
  SIM_SELLER_IDS,
  SIM_TOKENS,
  SIM_TOKEN_IDS,
  parseLimitAmount,
  simLimits,
  toWholeUnits,
  type PlaygroundCall,
  type PlaygroundDefaults,
  type SimSellerId,
  type SimTokenId,
} from "./scenario";

/** The four limits in the order the bridge checks them (SpendPolicy.check), keyed as the dictionaries key them. */
export const LIMIT_IDS = ["payTo", "assets", "perCall", "perSession"] as const;
export type LimitId = (typeof LIMIT_IDS)[number];

/** Each limit's environment variable in the bridge (homeView's limit items carry the same names). */
export const LIMIT_ENV: Readonly<Record<LimitId, string>> = {
  payTo: "CASCET_ALLOWED_PAYTO",
  assets: "CASCET_ALLOWED_ASSETS",
  perCall: "CASCET_MAX_PER_CALL",
  perSession: "CASCET_MAX_SESSION",
};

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

/** The limit an environment variable sets, or null for any other name. */
export function limitOfEnv(env: string): LimitId | null {
  return LIMIT_IDS.find((id) => LIMIT_ENV[id] === env) ?? null;
}

/** The controls of the "Your limits" column. A switched-off limit keeps its value for when it is switched back on. */
export interface PlaygroundControls {
  payTo: { on: boolean; ids: SimSellerId[] };
  assets: { on: boolean; ids: SimTokenId[] };
  /** Whole tokens, always a budget above zero (the fields only accept one: amounts.ts readTypedAmount). */
  perCall: { on: boolean; amount: string };
  perSession: { on: boolean; amount: string };
}

/**
 * The budget sliders, in whole tokens. The minimum is above zero (the bridge refuses a zero budget); the per-call
 * range covers every sample price (0.5 to 20), the per-session one a few sessions' worth. The fields beside them
 * take any budget, the slider then rests at its end.
 */
export const BUDGET_RANGES: Readonly<Record<"perCall" | "perSession", { min: number; max: number; step: number }>> = {
  perCall: { min: 0.5, max: 25, step: 0.5 },
  perSession: { min: 1, max: 60, step: 1 },
};

/** Every limit on, at the scenario's starting values. */
export function initialControls(defaults: PlaygroundDefaults): PlaygroundControls {
  return {
    payTo: { on: true, ids: [...defaults.payTo] },
    assets: { on: true, ids: [...defaults.tokens] },
    perCall: { on: true, amount: defaults.perCall },
    perSession: { on: true, amount: defaults.perSession },
  };
}

/** Switch a limit on or off. Returns the same object when nothing changes (no edit, no new version). */
export function switchLimit(controls: PlaygroundControls, id: LimitId, on: boolean): PlaygroundControls {
  if (controls[id].on === on) return controls;
  return { ...controls, [id]: { ...controls[id], on } } as PlaygroundControls;
}

/** Choose the sellers or tokens of an allowlist; unknown values are dropped and the list keeps the page's order. */
export function setAllowed(controls: PlaygroundControls, id: "payTo" | "assets", values: readonly string[]): PlaygroundControls {
  const known: readonly string[] = id === "payTo" ? SIM_SELLER_IDS : SIM_TOKEN_IDS;
  const ids = known.filter((value) => values.includes(value));
  const current: readonly string[] = controls[id].ids;
  if (ids.length === current.length && ids.every((value, i) => value === current[i])) return controls;
  return { ...controls, [id]: { ...controls[id], ids } } as PlaygroundControls;
}

/** Set a budget in whole tokens. Anything but a budget above zero is ignored, like an unchanged value. */
export function setBudget(controls: PlaygroundControls, id: "perCall" | "perSession", amount: string): PlaygroundControls {
  if (controls[id].amount === amount || parseLimitAmount(amount) === null) return controls;
  return { ...controls, [id]: { ...controls[id], amount } };
}

/** True when the controls hold exactly the starting values (the Reset button has nothing to do). */
export function isInitial(controls: PlaygroundControls, defaults: PlaygroundDefaults): boolean {
  const start = initialControls(defaults);
  const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));
  return (
    controls.payTo.on === start.payTo.on &&
    controls.assets.on === start.assets.on &&
    controls.perCall.on === start.perCall.on &&
    controls.perSession.on === start.perSession.on &&
    sameIds(controls.payTo.ids, start.payTo.ids) &&
    sameIds(controls.assets.ids, start.assets.ids) &&
    controls.perCall.amount === start.perCall.amount &&
    controls.perSession.amount === start.perSession.amount
  );
}

/** The limits the bridge would run with: a switched-off limit is null (not checked). */
export function controlsToLimits(controls: PlaygroundControls): SimLimits {
  return simLimits({
    payTo: controls.payTo.on ? controls.payTo.ids : null,
    tokens: controls.assets.on ? controls.assets.ids : null,
    perCall: controls.perCall.on ? controls.perCall.amount : null,
    perSession: controls.perSession.on ? controls.perSession.amount : null,
  });
}

/** Is a limit switched on in `limits`? */
export function isChecked(limits: SimLimits, id: LimitId): boolean {
  const value = { payTo: limits.allowedPayTo, assets: limits.allowedAssets, perCall: limits.maxPerCallRaw, perSession: limits.maxSessionRaw }[id];
  return value !== null;
}

/** The payment a sample call asks the bridge for (the fields of its 402 option that the four limits read). */
export function simCallOf(call: PlaygroundCall): SimCall {
  return { payTo: SIM_SELLERS[call.sellerId].payTo, asset: SIM_TOKENS[call.tokenId].hash, amountRaw: call.amountRaw };
}

/**
 * How a gate of the bridge looks: idle (on, not reached), off (switched off, the call passes through
 * unchecked), pass (checked and passed) or refuse (the gate that stopped the call).
 */
export type GateMark = "idle" | "off" | "pass" | "refuse";

/** The four gates before a call: switched-off limits open, the others waiting. In LIMIT_IDS order. */
export function restingGates(limits: SimLimits): GateMark[] {
  return LIMIT_IDS.map((id) => (isChecked(limits, id) ? "idle" : "off"));
}

/**
 * The four gates once `decision` was made under `limits`: every checked gate before the refusing one passed,
 * the refusing one refused, the ones after it were never reached; a paid call passed every checked gate.
 */
export function gateTrace(limits: SimLimits, decision: SimDecision): GateMark[] {
  const refusedAt = decision.ok ? LIMIT_IDS.length : LIMIT_IDS.indexOf(limitOf(decision.limit));
  return restingGates(limits).map((mark, i) => {
    if (mark === "off") return "off";
    if (i < refusedAt) return "pass";
    return i === refusedAt ? "refuse" : "idle";
  });
}

/** One decided call of the session log. */
export interface LogEntry {
  /** Increases with every call of the page visit (a stable React key, also across new sessions). */
  seq: number;
  call: PlaygroundCall;
  decision: SimDecision;
  /** The gates as the call left them (gateTrace). */
  trace: GateMark[];
  /** The controls' version the call was made under: the instrument clears its marks once the limits change. */
  version: number;
}

export interface SessionState {
  /** Raw units authorized this session, per token (counted when a call lands). */
  spent: SimSpent;
  /** Decided calls, newest first, at most MAX_LOG. */
  entries: readonly LogEntry[];
  /** The last seq handed out. */
  seq: number;
  /** A decided call still travelling on the track; its spending counts once it lands. */
  flight: { entry: LogEntry; spent: SimSpent } | null;
}

/** How many decided calls the log keeps. */
export const MAX_LOG = 24;

export const EMPTY_SESSION: SessionState = { spent: {}, entries: [], seq: 0, flight: null };

export type SessionAction =
  /** The agent calls a tool: decide now; `instant` (reduced motion) lands it at once, else it travels first. */
  | { type: "fire"; call: PlaygroundCall; limits: SimLimits; version: number; instant: boolean }
  /** The track finished playing call `seq`. A late signal for an older call is ignored. */
  | { type: "land"; seq: number }
  /** A new session: nothing spent, an empty log (the bridge restarting). */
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
 * decision sees the spending of every call before it, in the order the visitor made them (as the bridge does).
 */
export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case "fire": {
      const before = settle(state);
      const { decision, spent } = authorizeCall(action.limits, simCallOf(action.call), before.spent);
      const entry: LogEntry = {
        seq: before.seq + 1,
        call: action.call,
        decision,
        trace: gateTrace(action.limits, decision),
        version: action.version,
      };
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

/** One token's line of the session budget. Amounts in whole tokens. */
export interface BudgetRow {
  tokenId: SimTokenId;
  symbol: string;
  /** The session cap (the same for every token), or null when the per-session limit is off. */
  cap: string | null;
  spent: string;
  /** What is left under the cap (never below zero), or null without a cap. */
  left: string | null;
  /** left / cap, 0..1; 0 without a cap. */
  share: number;
  /** A quarter of the cap or less is left: the meter turns amber. */
  low: boolean;
}

/** The session budget per token: the cap applies to each token separately, as in the bridge. */
export function budgetRows(limits: SimLimits, spent: SimSpent): BudgetRow[] {
  const cap = limits.maxSessionRaw === null ? null : BigInt(limits.maxSessionRaw);
  return SIM_TOKEN_IDS.map((tokenId) => {
    const token = SIM_TOKENS[tokenId];
    const used = BigInt(spent[token.hash] ?? "0");
    const left = cap === null ? null : used >= cap ? 0n : cap - used;
    // Four decimal places are plenty for a bar; the division stays in bigint.
    const share = cap === null || left === null || cap === 0n ? 0 : Number((left * 10_000n) / cap) / 10_000;
    return {
      tokenId,
      symbol: token.symbol,
      cap: cap === null ? null : toWholeUnits(cap),
      spent: toWholeUnits(used),
      left: left === null ? null : toWholeUnits(left),
      share,
      low: cap !== null && share <= 0.25,
    };
  });
}
