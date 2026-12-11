import { test } from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../home-view";
import { refusalMessage, type SimDecision, type SimLimits } from "./policy-sim";
import { PLAYGROUND_DEFAULTS, SIM_SELLERS, SIM_TOKENS, playgroundScenario, toRawUnits, type PlaygroundCall } from "./scenario";
import {
  BUDGET_RANGES,
  EMPTY_SESSION,
  LIMIT_ENV,
  LIMIT_IDS,
  MAX_LOG,
  budgetRows,
  controlsToLimits,
  gateTrace,
  initialControls,
  isChecked,
  isInitial,
  lastOutcomes,
  latestEntry,
  limitOf,
  limitOfEnv,
  restingGates,
  sessionReducer,
  setAllowed,
  setBudget,
  switchLimit,
  type PlaygroundControls,
  type SessionState,
} from "./session";

const scenario = playgroundScenario(null);
const call = (id: string): PlaygroundCall => {
  const found = scenario.calls.find((c) => c.id === id);
  assert.ok(found, id);
  return found;
};
/** A made-up call with any price, for the edges of the budgets. */
const priced = (whole: string, over: Partial<PlaygroundCall> = {}): PlaygroundCall => ({
  ...call("market"),
  id: `market-${whole}`,
  amountRaw: toRawUnits(whole),
  amount: whole,
  ...over,
});

const DEFAULTS = initialControls(PLAYGROUND_DEFAULTS);
const LIMITS = controlsToLimits(DEFAULTS);
const withControls = (change: (c: PlaygroundControls) => void): SimLimits => {
  const controls = structuredClone(DEFAULTS);
  change(controls);
  return controlsToLimits(controls);
};

/** Fire calls one after the other (landing each at once), from `state`. */
function play(limits: SimLimits, ids: (string | PlaygroundCall)[], state: SessionState = EMPTY_SESSION): SessionState {
  return ids.reduce<SessionState>(
    (s, id) => sessionReducer(s, { type: "fire", call: typeof id === "string" ? call(id) : id, limits, version: 0, instant: true }),
    state,
  );
}
const decision = (state: SessionState): SimDecision => {
  const entry = latestEntry(state);
  assert.ok(entry, "a call was decided");
  return entry.decision;
};
const refusedBy = (state: SessionState) => {
  const d = decision(state);
  return d.ok ? "paid" : limitOf(d.limit);
};
const wcsprLeft = (state: SessionState, limits: SimLimits) => budgetRows(limits, state.spent).find((r) => r.tokenId === "wcspr")!;

test("the four limits keep the bridge's order and env names, and homeView lists them the same way", () => {
  assert.deepEqual(LIMIT_IDS, ["payTo", "assets", "perCall", "perSession"]);
  assert.deepEqual(
    homeView("en", null).limits.items.map((item) => limitOfEnv(item.env)),
    LIMIT_IDS,
  );
  for (const id of LIMIT_IDS) assert.equal(limitOfEnv(LIMIT_ENV[id]), id);
  assert.equal(limitOfEnv("CASCET_SOMETHING_ELSE"), null);
  assert.deepEqual(
    (["payTo", "asset", "perCall", "session"] as const).map(limitOf),
    ["payTo", "assets", "perCall", "perSession"],
  );
});

test("the budget sliders start above zero, hold the starting budgets on a step and reach every sample price", () => {
  for (const [id, range] of Object.entries(BUDGET_RANGES)) {
    assert.ok(range.min > 0, `${id}: a zero budget is not a budget`);
    assert.ok(range.min < range.max && range.step > 0, id);
  }
  const onStep = (whole: string, range: { min: number; step: number }) => Number.isInteger((Number(whole) - range.min) / range.step);
  assert.ok(onStep(PLAYGROUND_DEFAULTS.perCall, BUDGET_RANGES.perCall));
  assert.ok(onStep(PLAYGROUND_DEFAULTS.perSession, BUDGET_RANGES.perSession));
  for (const c of scenario.calls) {
    assert.ok(Number(c.amount) >= BUDGET_RANGES.perCall.min && Number(c.amount) <= BUDGET_RANGES.perCall.max, c.id);
  }
});

test("the starting controls switch every limit on at the scenario's values; a switch turns its limit off", () => {
  assert.deepEqual(LIMITS, {
    allowedPayTo: [SIM_SELLERS.data.payTo, SIM_SELLERS.research.payTo],
    allowedAssets: [SIM_TOKENS.wcspr.hash],
    maxPerCallRaw: "12000000000",
    maxSessionRaw: "30000000000",
  });
  assert.ok(isInitial(DEFAULTS, PLAYGROUND_DEFAULTS));
  const off = withControls((c) => {
    c.payTo.on = false;
    c.perSession.on = false;
  });
  assert.equal(off.allowedPayTo, null);
  assert.equal(off.maxSessionRaw, null);
  assert.deepEqual(
    LIMIT_IDS.map((id) => isChecked(off, id)),
    [false, true, true, false],
  );
  // A switched-off limit keeps its value for when it comes back.
  const controls = structuredClone(DEFAULTS);
  controls.perCall.on = false;
  assert.equal(controls.perCall.amount, "12");
  assert.ok(!isInitial(controls, PLAYGROUND_DEFAULTS));
  controls.perCall.on = true;
  assert.ok(isInitial(controls, PLAYGROUND_DEFAULTS));
  // The order of the chosen sellers does not matter.
  controls.payTo.ids = ["research", "data"];
  assert.ok(isInitial(controls, PLAYGROUND_DEFAULTS));
});

test("control edits are exact: no-ops keep the same object, lists keep the page's order, zero is never a budget", () => {
  assert.equal(switchLimit(DEFAULTS, "perCall", true), DEFAULTS);
  const off = switchLimit(DEFAULTS, "perCall", false);
  assert.deepEqual([off.perCall, DEFAULTS.perCall.on], [{ on: false, amount: "12" }, true], "the original is untouched");

  assert.equal(setAllowed(DEFAULTS, "payTo", ["research", "data"]), DEFAULTS, "same sellers in another order");
  assert.deepEqual(setAllowed(DEFAULTS, "payTo", ["lookalike", "data", "nobody"]).payTo.ids, ["data", "lookalike"]);
  assert.deepEqual(setAllowed(DEFAULTS, "assets", ["cx402", "wcspr"]).assets.ids, ["wcspr", "cx402"]);
  assert.deepEqual(setAllowed(DEFAULTS, "assets", []).assets.ids, []);

  assert.equal(setBudget(DEFAULTS, "perCall", "12"), DEFAULTS);
  assert.equal(setBudget(DEFAULTS, "perSession", "45").perSession.amount, "45");
  for (const bad of ["0", "0.0", "", "-2", "1,5", "abc"]) assert.equal(setBudget(DEFAULTS, "perCall", bad), DEFAULTS, bad);
  assert.equal(setBudget(DEFAULTS, "perCall", "0.000000001").perCall.amount, "0.000000001", "the smallest budget, one raw unit");
});

test("wrong payee: a seller off the list is refused with the bridge's own words; off, it is paid", () => {
  const refused = play(LIMITS, ["look-alike"]);
  assert.equal(refusedBy(refused), "payTo");
  const d = decision(refused);
  assert.ok(!d.ok);
  assert.equal(refusalMessage(d.reason), `payment refused: payTo 00${"ee".repeat(32)} is not allowlisted`);
  assert.deepEqual(refused.spent, {}, "a refused call spends nothing");

  assert.equal(refusedBy(play(withControls((c) => (c.payTo.on = false)), ["look-alike"])), "paid");
  assert.equal(refusedBy(play(withControls((c) => c.payTo.ids.push("lookalike")), ["look-alike"])), "paid");
});

test("an empty allowlist refuses every call at that gate", () => {
  const noSellers = withControls((c) => (c.payTo.ids = []));
  for (const c of scenario.calls) assert.equal(refusedBy(play(noSellers, [c])), "payTo", c.id);
  const noTokens = withControls((c) => (c.assets.ids = []));
  for (const c of scenario.calls.filter((c) => c.sellerId !== "lookalike")) assert.equal(refusedBy(play(noTokens, [c])), "assets", c.id);
});

test("wrong token: a token off the list is refused with the bridge's own words; allowed, it has its own session budget", () => {
  const refused = play(LIMITS, ["market-cx402"]);
  assert.equal(refusedBy(refused), "assets");
  const d = decision(refused);
  assert.ok(!d.ok);
  assert.equal(refusalMessage(d.reason), `payment refused: asset ${"c4".repeat(32)} is not allowlisted`);

  const both = withControls((c) => c.assets.ids.push("cx402"));
  const state = play(both, ["market", "market-cx402", "rwa"]);
  assert.equal(refusedBy(state), "paid");
  const rows = budgetRows(both, state.spent);
  assert.deepEqual(
    rows.map((r) => [r.symbol, r.spent, r.left]),
    [
      ["WCSPR", "17.55", "12.45"],
      ["CX402", "0.5", "29.5"],
    ],
  );
});

test("per call: a price equal to the limit is paid, one raw unit above it is refused, the slider minimum is never zero", () => {
  const atLimit = withControls((c) => (c.perCall.amount = "5.85"));
  assert.equal(refusedBy(play(atLimit, ["market"])), "paid");

  const justBelow = withControls((c) => (c.perCall.amount = "5.849999999"));
  const refused = play(justBelow, ["market"]);
  assert.equal(refusedBy(refused), "perCall");
  const d = decision(refused);
  assert.ok(!d.ok);
  assert.equal(refusalMessage(d.reason), "payment refused: price 5850000000 exceeds the per-call budget 5849999999");

  // The 20 WCSPR report is over the starting 12; switching the limit off lets it through.
  assert.equal(refusedBy(play(LIMITS, ["report"])), "perCall");
  assert.equal(refusedBy(play(withControls((c) => (c.perCall.on = false)), ["report"])), "paid");
  // A zero budget cannot reach the simulator: the bridge itself rejects it (policy-sim throws).
  assert.throws(() => play(withControls((c) => (c.perCall.amount = "0")), ["market"]));
});

test("per session: the starting limits pay three WCSPR calls and refuse the fourth; a new session starts from zero", () => {
  let state = play(LIMITS, ["market", "rwa", "yields"]);
  assert.equal(refusedBy(state), "paid");
  assert.equal(wcsprLeft(state, LIMITS).left, "0.75");
  assert.equal(wcsprLeft(state, LIMITS).low, true);

  state = play(LIMITS, ["market"], state);
  assert.equal(refusedBy(state), "perSession");
  const d = decision(state);
  assert.ok(!d.ok);
  assert.equal(
    refusalMessage(d.reason),
    `payment refused: price 5850000000 would exceed the session budget 30000000000 for asset ${"a1".repeat(32)} (already authorized 29250000000)`,
  );
  assert.equal(wcsprLeft(state, LIMITS).spent, "29.25", "the refused call is not counted");

  // A call that fits what is left still goes through: 29.25 + 0.75 = 30, exactly the cap.
  const exact = play(LIMITS, [priced("0.75")], state);
  assert.equal(refusedBy(exact), "paid");
  assert.deepEqual([wcsprLeft(exact, LIMITS).left, wcsprLeft(exact, LIMITS).share], ["0", 0]);
  // One raw unit more is refused.
  assert.equal(refusedBy(play(LIMITS, [priced("0.750000001")], state)), "perSession");

  const fresh = sessionReducer(state, { type: "newSession" });
  assert.deepEqual([fresh.spent, fresh.entries.length, fresh.flight], [{}, 0, null]);
  assert.equal(fresh.seq, state.seq, "seq keeps counting, so log keys stay unique");
  assert.equal(refusedBy(play(LIMITS, ["market"], fresh)), "paid");
});

test("per session: lowering the cap under what was spent leaves nothing, and switching it off removes the cap", () => {
  const state = play(LIMITS, ["market", "rwa"]);
  const lower = withControls((c) => (c.perSession.amount = "10"));
  assert.deepEqual(
    budgetRows(lower, state.spent).map((r) => [r.symbol, r.cap, r.left, r.share, r.low]),
    [
      ["WCSPR", "10", "0", 0, true],
      ["CX402", "10", "10", 1, false],
    ],
  );
  assert.equal(refusedBy(play(lower, [priced("0.5")], state)), "perSession");

  const off = withControls((c) => (c.perSession.on = false));
  assert.deepEqual(
    budgetRows(off, state.spent).map((r) => [r.cap, r.spent, r.left, r.share, r.low]),
    [
      [null, "17.55", null, 0, false],
      [null, "0", null, 0, false],
    ],
  );
  assert.equal(refusedBy(play(off, ["yields", "rwa", "market"], state)), "paid");
});

test("with every limit off the bridge pays anything; the starting limits refuse exactly one sample call per limit", () => {
  const none = withControls((c) => {
    c.payTo.on = false;
    c.assets.on = false;
    c.perCall.on = false;
    c.perSession.on = false;
  });
  for (const c of scenario.calls) assert.equal(refusedBy(play(none, [c])), "paid", c.id);

  const outcomes = ["market", "rwa", "yields", "market-cx402", "report", "look-alike", "market"].map((id, i, all) =>
    refusedBy(play(LIMITS, all.slice(0, i + 1))),
  );
  assert.deepEqual(outcomes, ["paid", "paid", "paid", "assets", "perCall", "payTo", "perSession"]);
});

test("the gates: checked ones before a refusal pass, the refusing one refuses, later ones are not reached", () => {
  assert.deepEqual(restingGates(LIMITS), ["idle", "idle", "idle", "idle"]);
  const trace = (limits: SimLimits, id: string) => {
    const entry = latestEntry(play(limits, [id]));
    assert.ok(entry);
    assert.deepEqual(entry.trace, gateTrace(limits, entry.decision));
    return entry.trace;
  };
  assert.deepEqual(trace(LIMITS, "market"), ["pass", "pass", "pass", "pass"]);
  assert.deepEqual(trace(LIMITS, "look-alike"), ["refuse", "idle", "idle", "idle"]);
  assert.deepEqual(trace(LIMITS, "market-cx402"), ["pass", "refuse", "idle", "idle"]);
  assert.deepEqual(trace(LIMITS, "report"), ["pass", "pass", "refuse", "idle"]);

  const someOff = withControls((c) => {
    c.payTo.on = false;
    c.perCall.on = false;
  });
  assert.deepEqual(restingGates(someOff), ["off", "idle", "off", "idle"]);
  assert.deepEqual(trace(someOff, "report"), ["off", "pass", "off", "pass"]);
  assert.deepEqual(trace(someOff, "market-cx402"), ["off", "refuse", "off", "idle"]);
});

test("a travelling call counts only once it lands; a second call lands the first before it is decided", () => {
  const fire = (state: SessionState, id: string): SessionState =>
    sessionReducer(state, { type: "fire", call: call(id), limits: LIMITS, version: 3, instant: false });

  const one = fire(EMPTY_SESSION, "rwa");
  assert.ok(one.flight);
  assert.deepEqual([one.spent, one.entries.length], [{}, 0]);
  assert.equal(latestEntry(one)?.call.id, "rwa", "the travelling call is the one shown");
  assert.equal(latestEntry(one)?.version, 3);
  assert.deepEqual(lastOutcomes(one), {}, "the call pad marks only landed calls");

  // A late signal for another call changes nothing.
  assert.equal(sessionReducer(one, { type: "land", seq: one.seq + 7 }), one);

  // Fired while rwa travels: rwa lands first, then yields is decided with rwa's spending, and so on.
  const three = fire(fire(one, "yields"), "rwa");
  assert.equal(three.entries.length, 2);
  const landed = sessionReducer(three, { type: "land", seq: three.seq });
  assert.equal(landed.flight, null);
  assert.deepEqual(
    landed.entries.map((e) => [e.call.id, e.decision.ok]),
    [
      ["rwa", false],
      ["yields", true],
      ["rwa", true],
    ],
  );
  assert.equal(refusedBy(landed), "perSession", "11.7 + 11.7 + 11.7 is over 30");
  assert.deepEqual(lastOutcomes(landed), { rwa: "refused", yields: "paid" }, "the newest outcome of each call");
});

test("the log keeps the newest calls only", () => {
  const many = Array.from({ length: MAX_LOG + 5 }, () => "look-alike");
  const state = play(LIMITS, many);
  assert.equal(state.entries.length, MAX_LOG);
  assert.equal(state.entries[0]?.seq, MAX_LOG + 5);
  assert.equal(state.seq, MAX_LOG + 5);
});

test("a fresh session shows the whole budget and no call", () => {
  assert.deepEqual(
    budgetRows(LIMITS, {}).map((r) => [r.symbol, r.cap, r.spent, r.left, r.share, r.low]),
    [
      ["WCSPR", "30", "0", "30", 1, false],
      ["CX402", "30", "0", "30", 1, false],
    ],
  );
  assert.equal(latestEntry(EMPTY_SESSION), null);
  assert.deepEqual(lastOutcomes(EMPTY_SESSION), {});
});
