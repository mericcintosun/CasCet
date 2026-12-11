import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECK_IDS } from "./status";
import { checksSummary, readLiveReport } from "./tools-status";

const IDS: readonly string[] = CHECK_IDS;

/** An /api/status body as the route serves it (2026-12-10, plus the fee payer). */
const body = {
  gateway: "https://cascet.mericcintosun.com",
  checkedAt: "2026-12-10T22:45:25.988Z",
  overall: "operational",
  checks: [
    { id: "discovery", state: "up", latencyMs: 492, detail: "x402 version 2, 3 paid tools listed" },
    { id: "mcp", state: "up", latencyMs: 478, detail: "answers MCP initialize (protocol 2025-06-18)" },
    { id: "paywall", state: "up", detail: "refuses an unpaid call with HTTP 402 and 2 payment options", latencyMs: 148 },
    { id: "upstream", state: "up", latencyMs: 478, detail: "tool server connected, 3 paid tools" },
    { id: "feePayer", state: "up", latencyMs: 640, detail: "fee payer 81d557c9… holds 9,976.86 CSPR" },
  ],
  facts: { gatewayVersion: "0.1.1" },
};

test("readLiveReport reads every check of a report, in its order", () => {
  const report = readLiveReport(body, IDS);
  assert.ok(report);
  assert.equal(report.overall, "operational");
  assert.equal(report.checkedAt, "2026-12-10T22:45:25.988Z");
  assert.deepEqual(
    report.checks.map((c) => [c.id, c.state, c.latencyMs]),
    [["discovery", "up", 492], ["mcp", "up", 478], ["paywall", "up", 148], ["upstream", "up", 478], ["feePayer", "up", 640]],
  );
  assert.equal(report.checks[4]!.detail, "fee payer 81d557c9… holds 9,976.86 CSPR");
});

test("readLiveReport keeps only known checks and states, once each, with bounded numbers and short details", () => {
  const report = readLiveReport(
    {
      ...body,
      checks: [
        { id: "mcp", state: "up", latencyMs: 12.6, detail: "ok" },
        { id: "mcp", state: "down", latencyMs: 1, detail: "a second mcp is ignored" },
        { id: "admin", state: "up", latencyMs: 1, detail: "unknown id" },
        { id: "paywall", state: "broken", latencyMs: 1, detail: "unknown state" },
        { id: "upstream", state: "down", latencyMs: -5, detail: "x".repeat(301) },
        { id: "feePayer", state: "skipped", latencyMs: Number.POSITIVE_INFINITY, detail: 42 },
        "not a check",
      ],
    },
    IDS,
  );
  assert.deepEqual(report?.checks, [
    { id: "mcp", state: "up", latencyMs: 13, detail: "ok" },
    { id: "upstream", state: "down", latencyMs: null, detail: "" },
    { id: "feePayer", state: "skipped", latencyMs: null, detail: "" },
  ]);
});

test("readLiveReport refuses anything that is not a status report", () => {
  for (const value of [null, "text", [], {}, { overall: "fine", checks: [] }, { overall: "up" }]) {
    assert.equal(readLiveReport(value, IDS), null, JSON.stringify(value));
  }
  // A report without checks, or without a valid time, is still a report.
  assert.deepEqual(readLiveReport({ overall: "down", checkedAt: "never" }, IDS), { overall: "down", checkedAt: null, checks: [] });
});

test("checksSummary says how many checks pass, and what the others did", () => {
  const states = (...s: ("up" | "degraded" | "down" | "skipped")[]) => s.map((state) => ({ state }));
  assert.equal(checksSummary(states("up", "up", "up", "up", "up")), "All 5 checks pass.");
  assert.equal(checksSummary(states("up", "up", "up", "up", "skipped")), "4 of 5 checks pass, 1 not checked.");
  assert.equal(checksSummary(states("up", "up", "down", "up", "degraded")), "3 of 5 checks pass, 1 fails, 1 with a warning.");
  assert.equal(checksSummary(states("down", "down", "skipped", "down", "skipped")), "0 of 5 checks pass, 3 fail, 2 not checked.");
  assert.equal(checksSummary([]), "No check results yet.");
});
