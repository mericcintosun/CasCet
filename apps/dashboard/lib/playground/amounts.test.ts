import { test } from "node:test";
import assert from "node:assert/strict";
import { decimalSeparator, fractionDigits, readTypedAmount, showAmount, showPrice, sliderAmount } from "./amounts";
import { parseLimitAmount, toRawUnits, toWholeUnits } from "./scenario";

test("amounts are written with the page language's decimal separator, digit for digit", () => {
  assert.equal(decimalSeparator("en"), ".");
  assert.equal(decimalSeparator("tr"), ",");
  assert.equal(showAmount("5.85", "en"), "5.85");
  assert.equal(showAmount("5.85", "tr"), "5,85");
  assert.equal(showAmount("12", "tr"), "12");
  assert.equal(showAmount("0.000000001", "tr"), "0,000000001");
  assert.equal(showAmount("1000000", "en"), "1000000", "no grouping: the text goes back into an input");
  assert.equal(showPrice("11.7", "WCSPR", "tr"), "11,7 WCSPR");
  assert.equal(showPrice("0.5", "CX402", "en"), "0.5 CX402");
});

test("a typed budget is read with either separator, and only a number above zero is a budget", () => {
  assert.equal(readTypedAmount("12"), "12");
  assert.equal(readTypedAmount(" 30 "), "30");
  assert.equal(readTypedAmount("5,85"), "5.85");
  assert.equal(readTypedAmount("5.85"), "5.85");
  assert.equal(readTypedAmount("012"), "12");
  assert.equal(readTypedAmount("12.50"), "12.5");
  assert.equal(readTypedAmount("0,000000001"), "0.000000001", "one raw unit is the smallest budget");
  for (const bad of ["", " ", "0", "0,0", "0.000000000", "-1", "1.2.3", "1,2.3", "1.0000000001", "abc", "1e3", ",5", "5,", "∞"]) {
    assert.equal(readTypedAmount(bad), null, JSON.stringify(bad));
  }
  // What it accepts is exactly what the simulator's own parser accepts.
  for (const ok of ["12", "5.85", "0.5", "29.25"]) assert.equal(parseLimitAmount(readTypedAmount(ok)!), toRawUnits(ok));
});

test("a slider position becomes an exact amount, and a counter keeps an amount's decimals", () => {
  assert.equal(sliderAmount(12.5, 0.5), "12.5");
  assert.equal(sliderAmount(30, 1), "30");
  assert.equal(sliderAmount(0.1 + 0.2, 0.1), "0.3");
  assert.equal(sliderAmount(11.700000000000001, 0.05), "11.7");
  for (const position of [0.5, 1, 5.5, 12, 24.5]) assert.equal(toRawUnits(sliderAmount(position, 0.5)), toRawUnits(String(position)));
  assert.equal(fractionDigits("5.85"), 2);
  assert.equal(fractionDigits("30"), 0);
  assert.equal(fractionDigits(toWholeUnits(29_250_000_000n)), 2);
});
