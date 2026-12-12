import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECK_IDS } from "../status/report";
import { localClockTime, readLiveReport } from "./status";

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
  facts: { gatewayVersion: "0.1.1", x402Version: 2, paidTools: 3 },
};

test("readLiveReport reads every check of a report, in its order, and keeps only what the page shows", () => {
  const report = readLiveReport(body, IDS);
  assert.deepEqual(report, {
    overall: "operational",
    checkedAt: "2026-12-10T22:45:25.988Z",
    checks: [
      { id: "discovery", state: "up" },
      { id: "mcp", state: "up" },
      { id: "paywall", state: "up" },
      { id: "upstream", state: "up" },
      { id: "feePayer", state: "up" },
    ],
  });
});

test("readLiveReport keeps only known checks and states, once each", () => {
  const report = readLiveReport(
    {
      ...body,
      checks: [
        { id: "mcp", state: "up" },
        { id: "mcp", state: "down" },
        { id: "admin", state: "up" },
        { id: "paywall", state: "broken" },
        { id: "upstream", state: "down" },
        { id: "feePayer", state: "skipped" },
        "not a check",
      ],
    },
    IDS,
  );
  assert.deepEqual(report?.checks, [
    { id: "mcp", state: "up" },
    { id: "upstream", state: "down" },
    { id: "feePayer", state: "skipped" },
  ]);
});

test("readLiveReport refuses anything that is not a status report", () => {
  for (const value of [null, "text", [], {}, { overall: "fine", checks: [] }, { overall: "up" }]) {
    assert.equal(readLiveReport(value, IDS), null, JSON.stringify(value));
  }
  // A report without checks or a valid time is still a report.
  assert.deepEqual(readLiveReport({ overall: "down", checkedAt: "never" }, IDS), { overall: "down", checkedAt: null, checks: [] });
});

test("localClockTime writes the check time on the visitor's clock, 24-hour, and refuses a non-date", () => {
  assert.equal(localClockTime("2026-12-10T22:45:25.988Z", "UTC"), "22:45");
  assert.equal(localClockTime("2026-12-10T22:45:25.988Z", "Europe/Istanbul"), "01:45");
  assert.equal(localClockTime("2026-12-10T00:05:00Z", "UTC"), "00:05");
  assert.equal(localClockTime("never"), null);
});
