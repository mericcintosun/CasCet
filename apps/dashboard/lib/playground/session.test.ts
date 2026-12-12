import { test } from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../home/view";
import type { SimDecision } from "./policy-sim";
import { PLAYGROUND_CALLS, PLAYGROUND_DEFAULTS, type PlaygroundCall, type PlaygroundControls } from "./scenario";
import {
  BUDGET_RANGES,
  EMPTY_SESSION,
  LIMIT_IDS,
  MAX_LOG,
  RESTING_GATES,
  budgetRows,
  gateTrace,
  initialControls,
  isInitial,
  lastOutcomes,
  latestEntry,
  limitOf,
  sessionReducer,
  setAllowed,
  setBudget,
  type SessionState,
} from "./session";

const call = (id: string): PlaygroundCall => {
  const found = PLAYGROUND_CALLS.find((c) => c.id === id);
  assert.ok(found, id);
  return found;
};
/** A made-up call with any price, for the edges of the budgets. */
const priced = (cents: number): PlaygroundCall => ({ ...call("cspr"), id: `cspr-${cents}`, cents });

const DEFAULTS = initialControls();
const withControls = (change: (c: PlaygroundControls) => void): PlaygroundControls => {
  const controls = initialControls();
  change(controls);
  return controls;
};

/** Fire calls one after the other (landing each at once), from `state`. */
function play(controls: PlaygroundControls, ids: (string | PlaygroundCall)[], state: SessionState = EMPTY_SESSION): SessionState {
  return ids.reduce<SessionState>(
    (s, id) => sessionReducer(s, { type: "fire", call: typeof id === "string" ? call(id) : id, controls, version: 0, instant: true }),
    state,
  );
}
const decision = (state: SessionState): SimDecision => {
  const entry = latestEntry(state);
  assert.ok(entry, "a call was decided");
  return entry.decision;
};
const blockedBy = (state: SessionState) => {
  const d = decision(state);
  return d.ok ? "paid" : limitOf(d.limit);
};

test("the four limits keep the order they are checked in, and homeView lists them the same way", () => {
  assert.deepEqual(LIMIT_IDS, ["payTo", "assets", "perCall", "perSession"]);
  for (const lang of ["en", "tr"] as const) {
    assert.deepEqual(
      homeView(lang).limits.items.map((item) => item.id),
      LIMIT_IDS,
    );
  }
  assert.deepEqual((["payTo", "asset", "perCall", "session"] as const).map(limitOf), ["payTo", "assets", "perCall", "perSession"]);
});

test("the budget sliders start above zero, hold the starting budgets on a step and reach every sample price", () => {
  for (const [id, range] of Object.entries(BUDGET_RANGES)) {
    assert.ok(range.min > 0 && range.min < range.max && range.step > 0, id);
    assert.ok(Number.isInteger(range.min) && Number.isInteger(range.step), `${id}: whole cents`);
  }
  const onStep = (cents: number, range: { min: number; step: number }) => Number.isInteger((cents - range.min) / range.step);
  assert.ok(onStep(PLAYGROUND_DEFAULTS.perCall, BUDGET_RANGES.perCall));
  assert.ok(onStep(PLAYGROUND_DEFAULTS.perSession, BUDGET_RANGES.perSession));
  for (const c of PLAYGROUND_CALLS) assert.ok(c.cents >= BUDGET_RANGES.perCall.min && c.cents <= BUDGET_RANGES.perCall.max, c.id);
});

test("control edits are exact: no-ops keep the same object, lists keep the page's order, zero is never a budget", () => {
  assert.deepEqual(DEFAULTS, PLAYGROUND_DEFAULTS);
  assert.notEqual(DEFAULTS.payTo, PLAYGROUND_DEFAULTS.payTo, "a copy: an edit never changes the defaults");
  assert.ok(isInitial(DEFAULTS));

  assert.equal(setAllowed(DEFAULTS, "payTo", ["research", "data"]), DEFAULTS, "same sellers in another order");
  assert.deepEqual(setAllowed(DEFAULTS, "payTo", ["unknown", "data", "nobody"]).payTo, ["data", "unknown"]);
  assert.deepEqual(setAllowed(DEFAULTS, "assets", ["other", "wcspr"]).assets, ["wcspr", "other"]);
  assert.deepEqual(setAllowed(DEFAULTS, "assets", []).assets, []);
  assert.ok(!isInitial(setAllowed(DEFAULTS, "assets", [])));
  assert.ok(isInitial({ ...DEFAULTS, payTo: ["research", "data"] }), "the order of the chosen sellers does not matter");

  assert.equal(setBudget(DEFAULTS, "perCall", 5), DEFAULTS);
  assert.equal(setBudget(DEFAULTS, "perSession", 45).perSession, 45);
  assert.ok(!isInitial(setBudget(DEFAULTS, "perSession", 45)));
  for (const bad of [0, -2, 1.5, Number.NaN]) assert.equal(setBudget(DEFAULTS, "perCall", bad), DEFAULTS, String(bad));
});

test("who it can pay: a seller off the list is blocked and nothing is spent; on the list, it is paid", () => {
  const blocked = play(DEFAULTS, ["unknown"]);
  assert.equal(blockedBy(blocked), "payTo");
  assert.deepEqual(blocked.spent, {}, "a blocked call spends nothing");
  assert.equal(blockedBy(play(withControls((c) => c.payTo.push("unknown")), ["unknown"])), "paid");
});

test("an empty list blocks every call at that check", () => {
  const noSellers = withControls((c) => (c.payTo = []));
  for (const c of PLAYGROUND_CALLS) assert.equal(blockedBy(play(noSellers, [c])), "payTo", c.id);
  const noTokens = withControls((c) => (c.assets = []));
  for (const c of PLAYGROUND_CALLS.filter((c) => c.sellerId !== "unknown")) assert.equal(blockedBy(play(noTokens, [c])), "assets", c.id);
});

test("which token: a token off the list is blocked; allowed, it has its own session budget and its own row", () => {
  assert.equal(blockedBy(play(DEFAULTS, ["gold-other"])), "assets");

  const both = withControls((c) => c.assets.push("other"));
  const state = play(both, ["cspr", "gold-other", "gold"]);
  assert.equal(blockedBy(state), "paid");
  assert.deepEqual(
    budgetRows(both, state.spent).map((r) => [r.tokenId, r.spent, r.left]),
    [
      ["wcspr", 7, 5],
      ["other", 5, 7],
    ],
  );
  // A token that was paid in keeps its row after it is taken off the list.
  assert.deepEqual(
    budgetRows(DEFAULTS, state.spent).map((r) => r.tokenId),
    ["wcspr", "other"],
  );
});

test("per call: a price equal to the limit is paid, one cent above it is blocked", () => {
  assert.equal(blockedBy(play(DEFAULTS, [priced(5)])), "paid");
  assert.equal(blockedBy(play(DEFAULTS, [priced(6)])), "perCall");
  assert.equal(blockedBy(play(DEFAULTS, ["report"])), "perCall");
  const raised = withControls((c) => {
    c.perCall = 10;
  });
  assert.equal(blockedBy(play(raised, ["report"])), "paid");
  // A zero budget cannot reach the simulator.
  assert.throws(() => play({ ...DEFAULTS, perCall: 0 }, ["cspr"]));
});

test("per session: the starting limits pay three calls and block the fourth; starting over begins from zero", () => {
  let state = play(DEFAULTS, ["cspr", "gold", "yields"]);
  assert.equal(blockedBy(state), "paid");
  assert.deepEqual(budgetRows(DEFAULTS, state.spent), [{ tokenId: "wcspr", cap: 12, spent: 12, left: 0, share: 0, low: true }]);

  state = play(DEFAULTS, ["cspr"], state);
  assert.equal(blockedBy(state), "perSession");
  assert.equal(budgetRows(DEFAULTS, state.spent)[0]!.spent, 12, "the blocked call is not counted");

  // Raising the limit lets the next call through; lowering it under what was spent leaves nothing.
  assert.equal(blockedBy(play(withControls((c) => (c.perSession = 20)), ["cspr"], state)), "paid");
  assert.deepEqual(
    budgetRows({ ...DEFAULTS, perSession: 6 }, state.spent).map((r) => [r.left, r.share]),
    [[0, 0]],
  );

  const fresh = sessionReducer(state, { type: "newSession" });
  assert.deepEqual([fresh.spent, fresh.entries.length, fresh.flight], [{}, 0, null]);
  assert.equal(fresh.seq, state.seq, "seq keeps counting, so log keys stay unique");
  assert.equal(blockedBy(play(DEFAULTS, ["cspr"], fresh)), "paid");
});

test("the starting limits block exactly one sample call per limit", () => {
  const outcomes = ["cspr", "gold", "yields", "gold-other", "report", "unknown", "cspr"].map((_, i, all) => blockedBy(play(DEFAULTS, all.slice(0, i + 1))));
  assert.deepEqual(outcomes, ["paid", "paid", "paid", "assets", "perCall", "payTo", "perSession"]);
});

test("the checks: those before a block pass, the blocking one refuses, later ones are not reached", () => {
  assert.deepEqual(RESTING_GATES, ["idle", "idle", "idle", "idle"]);
  const trace = (id: string) => {
    const entry = latestEntry(play(DEFAULTS, [id]));
    assert.ok(entry);
    assert.deepEqual(entry.trace, gateTrace(entry.decision));
    return entry.trace;
  };
  assert.deepEqual(trace("cspr"), ["pass", "pass", "pass", "pass"]);
  assert.deepEqual(trace("unknown"), ["refuse", "idle", "idle", "idle"]);
  assert.deepEqual(trace("gold-other"), ["pass", "refuse", "idle", "idle"]);
  assert.deepEqual(trace("report"), ["pass", "pass", "refuse", "idle"]);
  assert.deepEqual(latestEntry(play(DEFAULTS, ["cspr", "gold", "gold", "gold"]))!.trace, ["pass", "pass", "pass", "refuse"]);
});

test("a travelling call counts only once it lands; a second call lands the first before it is decided", () => {
  const fire = (state: SessionState, id: string): SessionState =>
    sessionReducer(state, { type: "fire", call: call(id), controls: DEFAULTS, version: 3, instant: false });

  const one = fire(EMPTY_SESSION, "gold");
  assert.ok(one.flight);
  assert.deepEqual([one.spent, one.entries.length], [{}, 0]);
  assert.equal(latestEntry(one)?.call.id, "gold", "the travelling call is the one shown");
  assert.equal(latestEntry(one)?.version, 3);
  assert.deepEqual(lastOutcomes(one), {}, "the call pad marks only landed calls");

  // A late signal for another call changes nothing.
  assert.equal(sessionReducer(one, { type: "land", seq: one.seq + 7 }), one);

  // Fired while gold travels: gold lands first, then yields is decided with gold's spending, and so on.
  const three = fire(fire(one, "yields"), "gold");
  assert.equal(three.entries.length, 2);
  const landed = sessionReducer(three, { type: "land", seq: three.seq });
  assert.equal(landed.flight, null);
  assert.deepEqual(
    landed.entries.map((e) => [e.call.id, e.decision.ok]),
    [
      ["gold", false],
      ["yields", true],
      ["gold", true],
    ],
  );
  assert.equal(blockedBy(landed), "perSession", "5 + 5 + 5 cents is over 12");
  assert.deepEqual(lastOutcomes(landed), { gold: "refused", yields: "paid" }, "the newest outcome of each call");
});

test("the log keeps the newest calls only, and a fresh session shows the whole budget and no call", () => {
  const state = play(DEFAULTS, Array.from({ length: MAX_LOG + 5 }, () => "unknown"));
  assert.equal(state.entries.length, MAX_LOG);
  assert.equal(state.entries[0]?.seq, MAX_LOG + 5);
  assert.equal(state.seq, MAX_LOG + 5);

  assert.deepEqual(budgetRows(DEFAULTS, {}), [{ tokenId: "wcspr", cap: 12, spent: 0, left: 12, share: 1, low: false }]);
  assert.deepEqual(
    budgetRows({ ...DEFAULTS, assets: [] }, {}).map((r) => r.tokenId),
    ["wcspr"],
    "with no token allowed the meter still has a row",
  );
  assert.equal(latestEntry(EMPTY_SESSION), null);
  assert.deepEqual(lastOutcomes(EMPTY_SESSION), {});
});
