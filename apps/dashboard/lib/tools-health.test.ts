import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHECK_TONE, HEALTH_TONE, MIN_LATENCY_SCALE_MS, latencyScale, latencyShare, medianLatency, passingCount } from "./tools-health";

const latencies = (...ms: (number | null)[]) => ms.map((latencyMs) => ({ latencyMs }));

test("every check state and panel state has a tone, and only a pass is lime", () => {
  assert.deepEqual(CHECK_TONE, { up: "signal", degraded: "warn", down: "down", skipped: "idle" });
  assert.deepEqual(HEALTH_TONE, { checking: "idle", unavailable: "idle", operational: "signal", degraded: "warn", down: "down" });
});

test("passingCount counts the checks that pass, nothing else", () => {
  const states = (...s: ("up" | "degraded" | "down" | "skipped")[]) => s.map((state) => ({ state }));
  assert.equal(passingCount(states("up", "up", "up", "up", "up")), 5);
  assert.equal(passingCount(states("up", "degraded", "down", "skipped", "up")), 2);
  assert.equal(passingCount([]), 0);
});

test("medianLatency is the middle answer time, ignoring checks that got none", () => {
  // The public test gateway's report of 2026-12-11: 291, 236, 38, 260, 988 ms.
  assert.equal(medianLatency(latencies(291, 236, 38, 260, 988)), 260);
  assert.equal(medianLatency(latencies(291, 236, 38, 260)), 248);
  assert.equal(medianLatency(latencies(100, 201)), 151);
  assert.equal(medianLatency(latencies(null, 40, null)), 40);
  assert.equal(medianLatency(latencies(null, null)), null);
  assert.equal(medianLatency([]), null);
});

test("the latency bars share one scale: at least a second, else the slowest answer rounded up to a half second", () => {
  assert.equal(latencyScale(latencies(291, 236, 38, 260, 988)), MIN_LATENCY_SCALE_MS);
  assert.equal(latencyScale(latencies(1001)), 1500);
  assert.equal(latencyScale(latencies(2500, null)), 2500);
  assert.equal(latencyScale(latencies(null)), 1000);
  assert.equal(latencyScale([]), 1000);
});

test("a bar's share is its time over the scale, never empty for an answer and never past the end", () => {
  assert.equal(latencyShare(500, 1000), 0.5);
  assert.equal(latencyShare(3, 1000), 0.02);
  assert.equal(latencyShare(0, 1000), 0.02);
  assert.equal(latencyShare(1800, 1000), 1);
  assert.equal(latencyShare(null, 1000), 0);
  assert.equal(latencyShare(500, 0), 0);
  assert.equal(latencyShare(500, Number.NaN), 0);
});

test("the health module imports only types, so the client bundle never pulls lib/status.ts", () => {
  const source = readFileSync(new URL("./tools-health.ts", import.meta.url), "utf8");
  for (const line of source.split("\n").filter((l) => l.startsWith("import "))) assert.match(line, /^import type /, line);
});
