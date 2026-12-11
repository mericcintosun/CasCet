import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitRaw, tickerValue } from "./tools-amounts";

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

test("splitRaw cuts a raw amount at the token's decimal point, digits unchanged", () => {
  assert.deepEqual(splitRaw("5850000000", 9), { whole: "5", fraction: "850000000" });
  assert.deepEqual(splitRaw("11700000000", 9), { whole: "11", fraction: "700000000" });
  assert.deepEqual(splitRaw("500000000", 9), { whole: "", fraction: "500000000" });
  assert.deepEqual(splitRaw("42", 0), { whole: "42", fraction: "" });
});

test("splitRaw marks no point it cannot place", () => {
  // 0.000000005 would need zeros the 402 does not write.
  assert.equal(splitRaw("5", 9), null);
  assert.equal(splitRaw("5.85", 2), null);
  assert.equal(splitRaw("", 0), null);
  assert.equal(splitRaw("100", -1), null);
  assert.equal(splitRaw("100", 1.5), null);
});

test("the amounts module imports nothing, so client components can use it", () => {
  const source = readFileSync(new URL("./tools-amounts.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /^import /m);
});
