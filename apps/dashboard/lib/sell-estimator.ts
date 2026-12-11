/**
 * The earnings estimator of /sell (components/pages/sell/earnings-estimator.tsx): price per call × calls a day ×
 * DAYS_PER_MONTH, the scales of its two sliders, the typed number of calls, and the public test gateway's live
 * prices it offers as quick picks. Pure and framework-free, so lib/sell-estimator.test.ts covers it.
 */
import type { GatewayPrices } from "./gateway-prices";

/** The month of the estimate. */
export const DAYS_PER_MONTH = 30;

/** Prices per call on the slider, in US dollars: a 1-2-3-5 series from a tenth of a cent to one dollar. */
export const PRICE_STOPS: readonly number[] = [0.001, 0.002, 0.003, 0.005, 0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1];

/** The calls slider runs on a log scale from MIN to MAX calls a day, in CALL_POSITIONS steps (+10 % a step). */
export const MIN_SLIDER_CALLS = 10;
export const MAX_SLIDER_CALLS = 100_000;
export const CALL_POSITIONS = 100;

/** The most calls a day the field takes; past the slider's end only typing gets there. */
export const MAX_CALLS_PER_DAY = 1_000_000;

/** Where the estimator starts: the price of the example tool ($0.02, lib/sell-content.ts) and a thousand calls a day. */
export const ESTIMATOR_DEFAULTS = { priceUsd: 0.02, callsPerDay: 1_000 } as const;

/** Millionths of a dollar: prices go down to $0.001, so the sums stay exact in whole numbers. */
const MICRO = 1_000_000;

export interface Estimate {
  /** US dollars a day. */
  perDay: number;
  /** US dollars a month (DAYS_PER_MONTH days). */
  perMonth: number;
  /** Paid calls a month. */
  callsPerMonth: number;
}

/**
 * What a tool earns at `priceUsd` a call and `callsPerDay` calls a day, before costs. Computed in millionths of a
 * dollar, so $0.003 × 1,000 calls is exactly $3, not 2.9999999999999996. Negative or non-finite input counts as 0.
 */
export function estimate(priceUsd: number, callsPerDay: number, days: number = DAYS_PER_MONTH): Estimate {
  const price = Number.isFinite(priceUsd) && priceUsd > 0 ? Math.round(priceUsd * MICRO) : 0;
  const calls = Number.isFinite(callsPerDay) && callsPerDay > 0 ? Math.floor(callsPerDay) : 0;
  const perDayMicro = price * calls;
  return {
    perDay: perDayMicro / MICRO,
    perMonth: (perDayMicro * days) / MICRO,
    callsPerMonth: calls * days,
  };
}

/** The index of the stop nearest to `value` on a log scale (the price slider's scale). Values at or below 0 give 0. */
export function nearestStop(stops: readonly number[], value: number): number {
  if (!(value > 0)) return 0;
  let best = 0;
  let bestDistance = Infinity;
  stops.forEach((stop, i) => {
    const distance = Math.abs(Math.log(stop) - Math.log(value));
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}

/** `value` rounded to two significant digits (3,467 → 3,500; 12.4 → 12), so the slider lands on round numbers. */
export function roundSignificant(value: number, digits = 2): number {
  if (!(value > 0)) return 0;
  const scale = 10 ** (Math.floor(Math.log10(value)) - digits + 1);
  return Math.round(value / scale) * scale;
}

/** Calls a day at a slider position (0 … CALL_POSITIONS): 10, 11, 12 … 1,000 … 100,000, rounded to two digits. */
export function callsAtPosition(position: number): number {
  const p = Math.min(Math.max(position, 0), CALL_POSITIONS);
  const span = Math.log10(MAX_SLIDER_CALLS / MIN_SLIDER_CALLS);
  return roundSignificant(MIN_SLIDER_CALLS * 10 ** ((span * p) / CALL_POSITIONS));
}

/** The slider position that shows `calls` a day: the nearest step, pinned to the ends outside the slider's range. */
export function positionOfCalls(calls: number): number {
  if (!(calls > MIN_SLIDER_CALLS)) return 0;
  const span = Math.log10(MAX_SLIDER_CALLS / MIN_SLIDER_CALLS);
  return Math.min(CALL_POSITIONS, Math.round((Math.log10(calls / MIN_SLIDER_CALLS) / span) * CALL_POSITIONS));
}

/**
 * A typed number of calls a day: digits, optionally grouped by thousands with a comma, a dot, a space or a
 * narrow no-break space ("1,000", "1.000", "10 000"), from 0 to MAX_CALLS_PER_DAY. Null for anything else.
 */
export function parseCallsPerDay(input: string): number | null {
  const text = input.trim();
  if (!/^(\d+|\d{1,3}([,.\s ]\d{3})+)$/.test(text)) return null;
  const value = Number(text.replace(/[,.\s ]/g, ""));
  return Number.isSafeInteger(value) && value <= MAX_CALLS_PER_DAY ? value : null;
}

/** Fraction digits for a dollar amount: three below a cent ($0.005), cents below $1,000, whole dollars from there. */
export function usdDigits(value: number): number {
  if (value > 0 && value < 0.01) return 3;
  return value < 1_000 ? 2 : 0;
}

/**
 * The dollar prices of a gateway's listed tools, without duplicates and sorted, for the quick picks; null when the
 * prices could not be read or carry no dollar price.
 */
export function livePriceStops(prices: GatewayPrices | null): number[] | null {
  if (!prices) return null;
  const usd = prices.tools.flatMap((tool) => (tool.listed && tool.usd !== null ? [Number(tool.usd)] : [])).filter((n) => Number.isFinite(n) && n > 0);
  if (usd.length === 0) return null;
  return [...new Set(usd)].sort((a, b) => a - b);
}
