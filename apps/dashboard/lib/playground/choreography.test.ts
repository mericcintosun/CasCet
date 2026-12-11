import { test } from "node:test";
import assert from "node:assert/strict";
import { FLIGHT, flightSeconds, flightSteps, type FlightStep } from "./choreography";
import { PLAYGROUND_CALLS } from "./scenario";
import { EMPTY_SESSION, initialControls, latestEntry, sessionReducer } from "./session";

const kinds = (steps: FlightStep[]) =>
  steps.map((s) => (s.kind === "travel" ? `travel:${s.leg}` : s.kind === "gate" ? `gate${s.index}:${s.mark}` : s.kind));

test("a paid call travels in, passes every check in order, travels out and arrives", () => {
  assert.deepEqual(kinds(flightSteps(["pass", "pass", "pass", "pass"])), [
    "travel:in",
    "gate0:pass",
    "gate1:pass",
    "gate2:pass",
    "gate3:pass",
    "travel:out",
    "arrive",
  ]);
});

test("a blocked call stops at the blocking check and snaps back; the checks after it are never visited", () => {
  assert.deepEqual(kinds(flightSteps(["refuse", "idle", "idle", "idle"])), ["travel:in", "gate0:refuse", "refuse"]);
  assert.deepEqual(kinds(flightSteps(["pass", "pass", "refuse", "idle"])), ["travel:in", "gate0:pass", "gate1:pass", "gate2:refuse", "refuse"]);
});

test("timings: a whole flight stays short", () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
  const paid = flightSteps(["pass", "pass", "pass", "pass"]);
  near(flightSeconds(paid), 2 * FLIGHT.leg + 4 * FLIGHT.gate);
  const blocked = flightSteps(["pass", "pass", "refuse", "idle"]);
  near(flightSeconds(blocked), FLIGHT.leg + 3 * FLIGHT.gate + FLIGHT.hold + FLIGHT.snapBack);
  assert.ok(flightSeconds(paid) < 2.5 && flightSeconds(blocked) < 2.5, "the visitor fires call after call");
});

test("every sample call's trace plays to the end its decision says: arrive when paid, refuse when not", () => {
  const controls = initialControls();
  let state = EMPTY_SESSION;
  for (const call of [...PLAYGROUND_CALLS, ...PLAYGROUND_CALLS]) {
    state = sessionReducer(state, { type: "fire", call, controls, version: 0, instant: true });
    const entry = latestEntry(state)!;
    const last = flightSteps(entry.trace).at(-1)!;
    assert.equal(last.kind, entry.decision.ok ? "arrive" : "refuse", call.id);
  }
});
