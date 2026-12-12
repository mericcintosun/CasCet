import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_MODES, isThemeMode, nextThemeMode } from "./theme";

test("the header toggle cycles light → dark → system → light", () => {
  assert.deepEqual([...THEME_MODES], ["light", "dark", "system"]);
  assert.equal(nextThemeMode("light"), "dark");
  assert.equal(nextThemeMode("dark"), "system");
  assert.equal(nextThemeMode("system"), "light");
});

test("isThemeMode accepts only the three settings next-themes stores", () => {
  for (const mode of THEME_MODES) assert.ok(isThemeMode(mode));
  for (const value of [undefined, null, "", "Dark", "auto", 1]) assert.ok(!isThemeMode(value), String(value));
});
