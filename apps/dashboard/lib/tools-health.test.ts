import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHECK_TONE, HEALTH_TONE, toolOnline } from "./tools-health";

test("every check state and panel state has a tone, and only a pass is lime", () => {
  assert.deepEqual(CHECK_TONE, { up: "signal", degraded: "warn", down: "down", skipped: "idle" });
  assert.deepEqual(HEALTH_TONE, { checking: "idle", unavailable: "idle", operational: "signal", degraded: "warn", down: "down" });
});

test("a tool is online when the gateway lists it and the live report does not say the gateway is down", () => {
  assert.equal(toolOnline("priced", "operational"), true);
  assert.equal(toolOnline("priced", "degraded"), true);
  assert.equal(toolOnline("noPrice", "operational"), true);
  assert.equal(toolOnline("priced", "down"), false);
  assert.equal(toolOnline("notOffered", "operational"), false);
  // Prices unread on the server, but the live checks pass: the live report wins.
  assert.equal(toolOnline("unread", "operational"), true);
  // Before a report, the server's prices decide.
  assert.equal(toolOnline("priced", "checking"), true);
  assert.equal(toolOnline("unread", "checking"), false);
  assert.equal(toolOnline("unread", "unavailable"), false);
});

test("the health module imports only types, so the client bundle never pulls lib/status.ts", () => {
  const source = readFileSync(new URL("./tools-health.ts", import.meta.url), "utf8");
  for (const line of source.split("\n").filter((l) => l.startsWith("import "))) assert.match(line, /^import type /, line);
});
