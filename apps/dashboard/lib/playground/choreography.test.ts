import { test } from "node:test";
import assert from "node:assert/strict";
import { FLIGHT, flightSeconds, flightSteps, type FlightStep } from "./choreography";
import { playgroundScenario } from "./scenario";
import { EMPTY_SESSION, controlsToLimits, initialControls, latestEntry, sessionReducer } from "./session";

const kinds = (steps: FlightStep[]) =>
  steps.map((s) => (s.kind === "travel" ? `travel:${s.leg}` : s.kind === "gate" ? `gate${s.index}:${s.mark}` : s.kind));

test("a paid call travels in, passes every gate in order (an off gate unchecked), travels out and arrives", () => {
  assert.deepEqual(kinds(flightSteps(["pass", "pass", "pass", "pass"])), [
    "travel:in",
    "gate0:pass",
    "gate1:pass",
    "gate2:pass",
    "gate3:pass",
    "travel:out",
    "arrive",
  ]);
  assert.deepEqual(kinds(flightSteps(["off", "pass", "off", "off"])), [
    "travel:in",
    "gate0:off",
    "gate1:pass",
    "gate2:off",
    "gate3:off",
    "travel:out",
    "arrive",
  ]);
});

test("a refused call stops at the refusing gate and snaps back; the gates after it are never visited", () => {
  assert.deepEqual(kinds(flightSteps(["refuse", "idle", "idle", "idle"])), ["travel:in", "gate0:refuse", "refuse"]);
  assert.deepEqual(kinds(flightSteps(["pass", "pass", "refuse", "idle"])), ["travel:in", "gate0:pass", "gate1:pass", "gate2:refuse", "refuse"]);
  assert.deepEqual(kinds(flightSteps(["off", "refuse", "off", "idle"])), ["travel:in", "gate0:off", "gate1:refuse", "refuse"]);
});

test("timings: an off gate is quicker than a checked one, and a whole flight stays short", () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
  const paid = flightSteps(["pass", "pass", "pass", "pass"]);
  near(flightSeconds(paid), 2 * FLIGHT.leg + 4 * FLIGHT.gate);
  assert.ok(flightSeconds(flightSteps(["off", "off", "off", "off"])) < flightSeconds(paid));
  const refused = flightSteps(["pass", "pass", "refuse", "idle"]);
  near(flightSeconds(refused), FLIGHT.leg + 3 * FLIGHT.gate + FLIGHT.hold + FLIGHT.snapBack);
  assert.ok(flightSeconds(paid) < 2.5 && flightSeconds(refused) < 2.5, "the visitor fires call after call");
});

test("every sample call's trace plays to the end its decision says: arrive when paid, refuse when not", () => {
  const scenario = playgroundScenario(null);
  const limits = controlsToLimits(initialControls(scenario.defaults));
  let state = EMPTY_SESSION;
  for (const call of [...scenario.calls, ...scenario.calls]) {
    state = sessionReducer(state, { type: "fire", call, limits, version: 0, instant: true });
    const entry = latestEntry(state)!;
    const last = flightSteps(entry.trace).at(-1)!;
    assert.equal(last.kind, entry.decision.ok ? "arrive" : "refuse", call.id);
  }
});
