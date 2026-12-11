import { test } from "node:test";
import assert from "node:assert/strict";
import { formatUtcTime, readStatusSummary } from "./status-summary";

test("readStatusSummary reads the overall state and the check time of a report", () => {
  assert.deepEqual(readStatusSummary({ overall: "operational", checkedAt: "2026-12-11T09:05:59.123Z", checks: [] }), {
    overall: "operational",
    checkedAt: "2026-12-11T09:05:59.123Z",
  });
  assert.deepEqual(readStatusSummary({ overall: "degraded", checkedAt: "not a date" }), { overall: "degraded", checkedAt: null });
  assert.deepEqual(readStatusSummary({ overall: "down" }), { overall: "down", checkedAt: null });
});

test("readStatusSummary rejects anything that is not a status report", () => {
  for (const body of [null, undefined, "operational", [], {}, { overall: "fine" }, { overall: "Operational" }, { overall: 1 }]) {
    assert.equal(readStatusSummary(body), null, JSON.stringify(body));
  }
});

test("formatUtcTime shows hours and minutes in UTC", () => {
  assert.equal(formatUtcTime("2026-12-11T09:05:59Z"), "09:05 UTC");
  assert.equal(formatUtcTime("2026-12-11T23:59:00+02:00"), "21:59 UTC");
  assert.equal(formatUtcTime("2026-12-11T00:00:00.000Z"), "00:00 UTC");
});
