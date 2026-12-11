import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECK_IDS } from "./status";
import { readLiveReport } from "./tools-status";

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
  // A report without checks, facts or a valid time is still a report.
  assert.deepEqual(readLiveReport({ overall: "down", checkedAt: "never" }, IDS), {
    overall: "down",
    checkedAt: null,
    checks: [],
    facts: { gatewayVersion: null, x402Version: null },
  });
});

test("readLiveReport keeps the gateway's version and x402 version only when they are well formed", () => {
  assert.deepEqual(readLiveReport(body, IDS)?.facts, { gatewayVersion: "0.1.1", x402Version: 2 });
  const facts = (value: unknown) => readLiveReport({ ...body, facts: value }, IDS)?.facts;
  assert.deepEqual(facts(undefined), { gatewayVersion: null, x402Version: null });
  assert.deepEqual(facts("0.1.1"), { gatewayVersion: null, x402Version: null });
  assert.deepEqual(facts({ gatewayVersion: "<b>1</b>", x402Version: 2.5 }), { gatewayVersion: null, x402Version: null });
  assert.deepEqual(facts({ gatewayVersion: "1.0.0-rc.1+build", x402Version: 0 }), { gatewayVersion: "1.0.0-rc.1+build", x402Version: null });
  assert.deepEqual(facts({ gatewayVersion: "x".repeat(33), x402Version: 100 }), { gatewayVersion: null, x402Version: null });
  assert.deepEqual(facts({ gatewayVersion: 1, x402Version: "2" }), { gatewayVersion: null, x402Version: null });
});
