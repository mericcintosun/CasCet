import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECK_IDS, overallOf, summarize, type CheckState } from "./report";

test("summarize: all pass is operational, none passes is down, anything between is degraded", () => {
  const states = (...s: ("up" | "down" | "skipped")[]) => s.map((state) => ({ state }));
  assert.equal(summarize(states("up", "up", "up", "up")), "operational");
  assert.equal(summarize(states("up", "up", "down", "up")), "degraded");
  assert.equal(summarize(states("up", "up", "skipped", "up")), "degraded");
  assert.equal(summarize(states("down", "down", "skipped", "down")), "down");
  assert.equal(summarize(states()), "down");
});

test("summarize: a degraded check is an answer, so it is never down", () => {
  assert.equal(summarize([{ state: "up" }, { state: "degraded" }]), "degraded");
  assert.equal(summarize([{ state: "degraded" }, { state: "down" }]), "degraded");
});

test("overallOf: the fee payer can lower operational to degraded, never lifts a down gateway, and a skipped one changes nothing", () => {
  const report = (gateway: CheckState[], feePayer?: CheckState) => [
    ...gateway.map((state, i) => ({ id: CHECK_IDS[i]!, state })),
    ...(feePayer === undefined ? [] : [{ id: "feePayer" as const, state: feePayer }]),
  ];
  const allUp: CheckState[] = ["up", "up", "up", "up"];
  assert.equal(overallOf(report(allUp, "up")), "operational");
  assert.equal(overallOf(report(allUp, "skipped")), "operational");
  assert.equal(overallOf(report(allUp, "degraded")), "degraded");
  assert.equal(overallOf(report(allUp, "down")), "degraded");
  assert.equal(overallOf(report(["up", "up", "down", "up"], "up")), "degraded");
  assert.equal(overallOf(report(["down", "down", "skipped", "down"], "up")), "down");
  assert.equal(overallOf(report(["down", "down", "skipped", "down"], "skipped")), "down");
  // A report without the fee payer (as before it existed): the gateway's checks decide alone.
  assert.equal(overallOf(report(allUp)), "operational");
});
