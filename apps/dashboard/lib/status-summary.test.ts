import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatusSummary } from "./status-summary";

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
