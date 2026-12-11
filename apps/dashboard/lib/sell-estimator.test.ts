import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { GatewayPrices } from "./gateway-prices";
import { readGatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { EXAMPLE_PRICE_USD } from "./sell-content";
import {
  CALL_POSITIONS,
  DAYS_PER_MONTH,
  ESTIMATOR_DEFAULTS,
  MAX_CALLS_PER_DAY,
  MAX_SLIDER_CALLS,
  MIN_SLIDER_CALLS,
  PRICE_STOPS,
  callsAtPosition,
  estimate,
  livePriceStops,
  nearestStop,
  parseCallsPerDay,
  positionOfCalls,
  roundSignificant,
  usdDigits,
} from "./sell-estimator";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const live = () =>
  readGatewayPrices(PUBLIC_TEST_GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T12:00:00Z"))!;

test("an estimate is price × calls a day × days, exact to the micro-dollar", () => {
  assert.deepEqual(estimate(0.02, 1_000), { perDay: 20, perMonth: 600, callsPerMonth: 30_000 });
  // 0.003 × 1000 in floating point is 2.9999999999999996.
  assert.equal(estimate(0.003, 1_000).perDay, 3);
  assert.equal(estimate(0.001, 1).perMonth, 0.03);
  assert.equal(estimate(0.1, 3).perDay, 0.3);
  assert.equal(estimate(1, MAX_CALLS_PER_DAY).perMonth, 30_000_000);
  assert.equal(estimate(0.5, 10, 7).perMonth, 35);
  assert.equal(DAYS_PER_MONTH, 30);
});

test("an estimate counts a negative or non-numeric price or number of calls as 0, and whole calls only", () => {
  assert.deepEqual(estimate(-0.02, 1_000), { perDay: 0, perMonth: 0, callsPerMonth: 30_000 });
  assert.deepEqual(estimate(Number.NaN, 1_000), { perDay: 0, perMonth: 0, callsPerMonth: 30_000 });
  assert.deepEqual(estimate(0.02, -5), { perDay: 0, perMonth: 0, callsPerMonth: 0 });
  assert.deepEqual(estimate(0.02, Number.POSITIVE_INFINITY), { perDay: 0, perMonth: 0, callsPerMonth: 0 });
  assert.equal(estimate(0.02, 10.9).callsPerMonth, 300);
});

test("the estimator starts at the example tool's price, which is a stop of the price slider", () => {
  assert.equal(ESTIMATOR_DEFAULTS.priceUsd, Number(EXAMPLE_PRICE_USD));
  assert.ok(PRICE_STOPS.includes(ESTIMATOR_DEFAULTS.priceUsd));
  assert.equal(callsAtPosition(positionOfCalls(ESTIMATOR_DEFAULTS.callsPerDay)), ESTIMATOR_DEFAULTS.callsPerDay);
  for (let i = 1; i < PRICE_STOPS.length; i++) assert.ok(PRICE_STOPS[i] > PRICE_STOPS[i - 1]);
});

test("nearestStop finds the closest price on a log scale", () => {
  assert.equal(nearestStop(PRICE_STOPS, 0.02), PRICE_STOPS.indexOf(0.02));
  assert.equal(nearestStop(PRICE_STOPS, 0.0125), PRICE_STOPS.indexOf(0.01));
  assert.equal(nearestStop(PRICE_STOPS, 0.016), PRICE_STOPS.indexOf(0.02));
  assert.equal(nearestStop(PRICE_STOPS, 40), PRICE_STOPS.length - 1);
  assert.equal(nearestStop(PRICE_STOPS, 0.00001), 0);
  assert.equal(nearestStop(PRICE_STOPS, 0), 0);
  assert.equal(nearestStop(PRICE_STOPS, -1), 0);
});

test("roundSignificant keeps two significant digits", () => {
  assert.equal(roundSignificant(3_467), 3_500);
  assert.equal(roundSignificant(12.4), 12);
  assert.equal(roundSignificant(100_000), 100_000);
  assert.equal(roundSignificant(98_765, 3), 98_800);
  assert.equal(roundSignificant(0), 0);
  assert.equal(roundSignificant(-4), 0);
});

test("the calls slider runs from 10 to 100,000 calls a day on a log scale, on round numbers, always rising", () => {
  assert.equal(callsAtPosition(0), MIN_SLIDER_CALLS);
  assert.equal(callsAtPosition(CALL_POSITIONS / 2), 1_000);
  assert.equal(callsAtPosition(CALL_POSITIONS), MAX_SLIDER_CALLS);
  assert.equal(callsAtPosition(-3), MIN_SLIDER_CALLS);
  assert.equal(callsAtPosition(CALL_POSITIONS + 9), MAX_SLIDER_CALLS);
  for (let p = 1; p <= CALL_POSITIONS; p++) {
    const calls = callsAtPosition(p);
    assert.ok(calls > callsAtPosition(p - 1), `position ${p}`);
    assert.equal(roundSignificant(calls), calls, `position ${p} shows a round number`);
    assert.equal(positionOfCalls(calls), p, `position ${p} round-trips`);
  }
});

test("positionOfCalls pins typed numbers outside the slider to its ends", () => {
  assert.equal(positionOfCalls(0), 0);
  assert.equal(positionOfCalls(3), 0);
  assert.equal(positionOfCalls(MAX_CALLS_PER_DAY), CALL_POSITIONS);
  assert.equal(positionOfCalls(Number.NaN), 0);
  assert.equal(positionOfCalls(1_020), CALL_POSITIONS / 2);
});

test("a typed number of calls takes plain digits or thousands groups, and nothing else", () => {
  assert.equal(parseCallsPerDay("1000"), 1_000);
  assert.equal(parseCallsPerDay(" 250 "), 250);
  assert.equal(parseCallsPerDay("0"), 0);
  assert.equal(parseCallsPerDay("1,000"), 1_000);
  assert.equal(parseCallsPerDay("1.000"), 1_000);
  assert.equal(parseCallsPerDay("10 000"), 10_000);
  assert.equal(parseCallsPerDay("10 000"), 10_000);
  assert.equal(parseCallsPerDay("1,000,000"), MAX_CALLS_PER_DAY);
  for (const bad of ["", "abc", "1.5", "-3", "1e5", "12,34", "1,0000", "1_000", "1,000,001", "99999999999999999999"]) {
    assert.equal(parseCallsPerDay(bad), null, JSON.stringify(bad));
  }
});

test("dollar amounts show a tenth of a cent below a cent, cents below $1,000, whole dollars from there", () => {
  assert.equal(usdDigits(0.005), 3);
  assert.equal(usdDigits(0.01), 2);
  assert.equal(usdDigits(999.99), 2);
  assert.equal(usdDigits(1_000), 0);
  assert.equal(usdDigits(0), 2);
});

test("the quick picks are the public test gateway's listed dollar prices, once each, in order", () => {
  assert.deepEqual(livePriceStops(live()), [0.01, 0.02]);
  assert.equal(livePriceStops(null), null);
  const prices = live();
  const unlisted: GatewayPrices = { ...prices, tools: prices.tools.map((t) => ({ ...t, listed: false })) };
  assert.equal(livePriceStops(unlisted), null);
  const noUsd: GatewayPrices = { ...prices, tools: prices.tools.map((t) => ({ ...t, usd: null })) };
  assert.equal(livePriceStops(noUsd), null);
});
