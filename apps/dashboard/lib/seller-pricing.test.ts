import { test } from "node:test";
import assert from "node:assert/strict";
import { PRICE_CENTS, centsOf, settleScale, stepCents, tokenAmountForUsd, usdOfCents } from "./seller-pricing";

test("a dollar price becomes whole cents, and anything else is not a stepper price", () => {
  assert.equal(centsOf("0.02"), 2);
  assert.equal(centsOf("0.1"), 10);
  assert.equal(centsOf("1"), 100);
  assert.equal(centsOf("0.010"), 1);
  assert.equal(centsOf("0.015"), null, "not a whole cent");
  assert.equal(centsOf("0"), null, "below the range");
  assert.equal(centsOf("1.01"), null, "above the range");
  assert.equal(centsOf("$0.02"), null);
  assert.equal(centsOf("-0.02"), null);
  assert.equal(centsOf(""), null);
});

test("cents are written as a price tag, always with two fraction digits", () => {
  assert.equal(usdOfCents(1), "0.01");
  assert.equal(usdOfCents(30), "0.30");
  assert.equal(usdOfCents(100), "1.00");
  assert.equal(usdOfCents(150), "1.50");
  assert.throws(() => usdOfCents(1.5));
  assert.throws(() => usdOfCents(-1));
});

test("a press moves one cent and never leaves the range", () => {
  assert.equal(stepCents(2, 1), 3);
  assert.equal(stepCents(2, -1), 1);
  assert.equal(stepCents(PRICE_CENTS.min, -1), PRICE_CENTS.min);
  assert.equal(stepCents(PRICE_CENTS.max, 1), PRICE_CENTS.max);
});

test("the token amount is exact decimal math, rounded half up", () => {
  assert.equal(tokenAmountForUsd("0.01", "585"), "5.85");
  assert.equal(tokenAmountForUsd("0.02", "585"), "11.7");
  assert.equal(tokenAmountForUsd("0.03", "585"), "17.55");
  assert.equal(tokenAmountForUsd("1.00", "585"), "585");
  assert.equal(tokenAmountForUsd("0.07", "0.1"), "0.007");
  // Four fraction digits by default: 0.0000495 rounds down to 0, 0.000075 rounds half up to 0.0001.
  assert.equal(tokenAmountForUsd("0.33", "0.00015"), "0");
  assert.equal(tokenAmountForUsd("0.5", "0.00015"), "0.0001");
  assert.equal(tokenAmountForUsd("0.03", "585", 1), "17.6");
  assert.throws(() => tokenAmountForUsd("abc", "585"));
});

test("the settle scale places the range and the median on a 5-second axis", () => {
  const scale = settleScale({ min: 4.2, max: 13.7, median: 11.0, payments: 27 });
  assert.equal(scale.axisMax, 15);
  assert.deepEqual(scale.ticks, [0, 5, 10, 15]);
  assert.equal(scale.start, 28);
  assert.equal(scale.width, 63.3);
  assert.equal(scale.median, 73.3);
  assert.deepEqual(scale.rounded, { min: 4, max: 14, median: 11 });
  assert.equal(settleScale({ min: 1, max: 2, median: 1.5, payments: 3 }).axisMax, 5);
  assert.equal(settleScale({ min: 5, max: 20, median: 10, payments: 3 }).axisMax, 20);
  assert.throws(() => settleScale({ min: 5, max: 4, median: 4.5, payments: 1 }));
  assert.throws(() => settleScale({ min: 1, max: 4, median: 5, payments: 1 }));
});
