import { test } from "node:test";
import assert from "node:assert/strict";
import { cubicBezier as motionCubicBezier } from "motion";
import { EASE } from "../motion/tokens";
import {
  FLOW_BEAMS,
  FLOW_LIMITS,
  FLOW_PHASES,
  GATEWAY_AT,
  PER_CALL_RING,
  START_FRAME,
  beamArrivalMs,
  beamsInFlight,
  cubicBezier,
  flowScript,
  frameAt,
  headArrival,
  nodeStates,
  otherScenario,
  phaseCueIndex,
  phaseEndIndex,
  phaseSpans,
  progressFor,
  travelEase,
  typingMs,
  type FlowCue,
  type FlowScript,
} from "./timeline";

const REFUSAL_LENGTH = 76;
const paid = flowScript("paid");
const refused = flowScript("refused", REFUSAL_LENGTH);
const end = (script: FlowScript) => frameAt(script, script.cues.length - 1);
const cueAt = (script: FlowScript, match: (cue: FlowCue) => boolean) => {
  const cue = script.cues.find(match);
  assert.ok(cue, "cue not found");
  return cue.at;
};

test("the travel curve is the one motion animates the Beam along (EASE.inOut)", () => {
  const theirs = motionCubicBezier(...EASE.inOut);
  for (let i = 0; i <= 100; i++) {
    const x = i / 100;
    assert.ok(Math.abs(travelEase(x) - theirs(x)) < 1e-4, `differs at ${x}`);
  }
  const linear = cubicBezier(0, 0, 1, 1);
  assert.ok(Math.abs(linear(0.3) - 0.3) < 1e-6);
});

test("progressFor inverts an easing, and a pulse's head arrives before its tail has drained", () => {
  for (const value of [0, 0.1, 0.5, 0.86, 1]) assert.ok(Math.abs(travelEase(progressFor(value)) - value) < 1e-6, `${value}`);
  // The head of a 0.16-long pulse reaches the end of its path at about 64% of the pass.
  const head = headArrival(1, 0.16);
  assert.ok(head > 0.6 && head < 0.67, `${head}`);
  assert.ok(headArrival(0.5, 0.16) < head, "earlier on the path is earlier in time");
  assert.equal(beamArrivalMs("request"), Math.round(headArrival(1, FLOW_BEAMS.request.segment) * FLOW_BEAMS.request.duration * 1000));
});

test("a script is sorted, starts with the limits phase and ends with one end cue", () => {
  for (const script of [paid, refused]) {
    for (let i = 1; i < script.cues.length; i++) assert.ok(script.cues[i]!.at >= script.cues[i - 1]!.at, `${script.scenario} cue ${i}`);
    assert.deepEqual(script.cues[0], { at: 0, kind: "phase", phase: "limits" });
    assert.equal(script.cues.at(-1)!.kind, "end");
    assert.equal(script.cues.filter((c) => c.kind === "end").length, 1);
    assert.equal(script.duration, script.cues.at(-1)!.at);
    // The three phases in caption order.
    const phases = script.cues.filter((c) => c.kind === "phase").map((c) => (c.kind === "phase" ? c.phase : null));
    assert.deepEqual(phases, [...FLOW_PHASES]);
  }
});

test("the paid run: every ring passes, the payment reaches the seller and settles on Casper", () => {
  const frame = end(paid);
  assert.deepEqual(frame.rings, ["pass", "pass", "pass", "pass"]);
  assert.equal(frame.gateway, "paid");
  assert.equal(frame.agent, "answered");
  assert.equal(frame.priced, true);
  assert.equal(frame.seller, true);
  assert.equal(frame.ledger, true);
  assert.deepEqual([...frame.trails].sort(), ["payment", "settle"]);
  assert.equal(frame.outcome, "paid");
  assert.equal(frame.phase, "check");
  assert.deepEqual(beamsInFlight(paid, -1, paid.cues.length - 1), ["request", "price", "payment", "settle"]);
});

test("the refused run: the per-call ring refuses, the one after it is never checked, nothing leaves the bridge", () => {
  const frame = end(refused);
  assert.equal(FLOW_LIMITS[PER_CALL_RING], "perCall");
  assert.deepEqual(frame.rings, ["pass", "pass", "fail", "skip"]);
  assert.equal(frame.gateway, "asked", "the gateway named a price and got no payment");
  assert.equal(frame.agent, "refused");
  assert.equal(frame.seller, false);
  assert.equal(frame.ledger, false);
  assert.deepEqual(frame.trails, ["error"]);
  assert.equal(frame.outcome, "refused");
  assert.deepEqual(beamsInFlight(refused, -1, refused.cues.length - 1), ["request", "price", "error"]);
  // The run lasts until the refusal line is typed out.
  const outcome = cueAt(refused, (c) => c.kind === "outcome");
  assert.ok(refused.duration - outcome >= typingMs(REFUSAL_LENGTH));
});

test("things light when the pulse's head reaches them", () => {
  const request = cueAt(paid, (c) => c.kind === "beam" && c.beam === "request");
  assert.equal(cueAt(paid, (c) => c.kind === "gateway" && c.state === "asked"), request + beamArrivalMs("request"));
  const payment = cueAt(paid, (c) => c.kind === "beam" && c.beam === "payment");
  const through = cueAt(paid, (c) => c.kind === "gateway" && c.state === "paid");
  assert.equal(through, payment + beamArrivalMs("payment", GATEWAY_AT));
  assert.equal(cueAt(paid, (c) => c.kind === "beam" && c.beam === "settle"), through, "the settlement sets off at the gateway");
  assert.equal(cueAt(paid, (c) => c.kind === "seller"), payment + beamArrivalMs("payment"));
  assert.equal(cueAt(paid, (c) => c.kind === "ledger"), through + beamArrivalMs("settle"));
  // The payment leaves only after the last ring has passed; the refusal only after the per-call ring refused.
  const lastPass = Math.max(...paid.cues.filter((c) => c.kind === "ring" && c.state === "pass").map((c) => c.at));
  assert.ok(payment > lastPass);
  const fail = cueAt(refused, (c) => c.kind === "ring" && c.state === "fail");
  assert.ok(cueAt(refused, (c) => c.kind === "beam" && c.beam === "error") > fail);
  // Rings check one at a time, slow enough to follow.
  const checks = paid.cues.filter((c) => c.kind === "ring" && c.state === "pass").map((c) => c.at);
  for (let i = 1; i < checks.length; i++) assert.ok(checks[i]! - checks[i - 1]! >= 200);
});

test("frames build up cue by cue from the start frame", () => {
  assert.deepEqual(frameAt(paid, -1), START_FRAME);
  const armed = frameAt(paid, phaseCueIndex(paid, "ask") - 1);
  assert.deepEqual(armed.rings, ["armed", "armed", "armed", "armed"]);
  assert.equal(armed.gateway, "idle");
  const asked = frameAt(paid, phaseEndIndex(paid, "ask"));
  assert.equal(asked.gateway, "asked");
  assert.equal(asked.priced, true);
  assert.equal(asked.outcome, null);
  assert.equal(phaseEndIndex(paid, "check"), paid.cues.length - 1);
});

test("phase spans cover the run without gaps", () => {
  for (const script of [paid, refused]) {
    const spans = phaseSpans(script);
    assert.equal(spans.limits.start, 0);
    assert.equal(spans.limits.start + spans.limits.length, spans.ask.start);
    assert.equal(spans.ask.start + spans.ask.length, spans.check.start);
    assert.equal(spans.check.start + spans.check.length, script.duration);
    for (const phase of FLOW_PHASES) assert.ok(spans[phase].length > 0, phase);
  }
});

test("beamsInFlight skips beams before a seek point", () => {
  const ask = phaseCueIndex(paid, "check");
  assert.deepEqual(beamsInFlight(paid, ask - 1, paid.cues.length - 1), ["payment", "settle"]);
  assert.deepEqual(beamsInFlight(paid, paid.cues.length - 1, paid.cues.length - 1), []);
});

test("node states follow the frame: who got paid, who refused, what settled", () => {
  assert.deepEqual(nodeStates(START_FRAME), { agent: "idle", bridge: "active", gateway: "idle", seller: "idle", facilitator: "idle" });
  assert.deepEqual(nodeStates(end(paid)), { agent: "paid", bridge: "paid", gateway: "paid", seller: "paid", facilitator: "settled" });
  assert.deepEqual(nodeStates(end(refused)), { agent: "refused", bridge: "refused", gateway: "active", seller: "idle", facilitator: "idle" });
  const asking = frameAt(paid, phaseEndIndex(paid, "ask"));
  assert.equal(nodeStates(asking).agent, "active");
  assert.equal(nodeStates(asking).gateway, "active");
});

test("the scenarios alternate", () => {
  assert.equal(otherScenario("paid"), "refused");
  assert.equal(otherScenario("refused"), "paid");
  assert.equal(typingMs(0), 0);
  assert.ok(typingMs(62) >= 990 && typingMs(62) <= 1010);
});
