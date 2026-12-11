import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tickerValue } from "./tools-amounts";

test("tickerValue gives NumberTicker the number and the digits the exact decimal had", () => {
  assert.deepEqual(tickerValue("5.85"), { value: 5.85, decimals: 2 });
  assert.deepEqual(tickerValue("0.5"), { value: 0.5, decimals: 1 });
  assert.deepEqual(tickerValue("1"), { value: 1, decimals: 0 });
  assert.deepEqual(tickerValue("0.01"), { value: 0.01, decimals: 2 });
  assert.deepEqual(tickerValue("11.700"), { value: 11.7, decimals: 3 });
});

test("tickerValue refuses anything that is not a plain decimal it can count exactly", () => {
  for (const text of ["", "1e9", "-1", "1.", ".5", "1,5", " 1", "NaN", "Infinity", "0x10", "1".repeat(16), `1.${"0".repeat(13)}`]) {
    assert.equal(tickerValue(text), null, JSON.stringify(text));
  }
});

test("the amounts module imports nothing, so client components can use it", () => {
  const source = readFileSync(new URL("./tools-amounts.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /^import /m);
});
