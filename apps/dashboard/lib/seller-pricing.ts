/**
 * The arithmetic behind the homepage's seller section: the price stepper ("Price each tool": a price per call in
 * US cents and the token amount a buyer pays at a gateway's rate) and the settle-time scale ("Paid in seconds").
 * Exact decimal math on strings and BigInt, so 0.03 × 585 is 17.55 and never 17.549999. Pure and plain data:
 * the client component calls it on every press.
 */

/** The stepper's range: one cent to one dollar per call, one cent per press. */
export const PRICE_CENTS = { min: 1, max: 100, step: 1 } as const;

const DECIMAL = /^(\d{1,15})(?:\.(\d{1,12}))?$/;

/** "0.02" → { units: 2n, scale: 2 } (value = units / 10^scale). Throws on anything but a plain non-negative decimal. */
function parseDecimal(text: string): { units: bigint; scale: number } {
  const match = DECIMAL.exec(text.trim());
  if (!match) throw new Error(`not a decimal: ${JSON.stringify(text)}`);
  const fraction = match[2] ?? "";
  return { units: BigInt(`${match[1]}${fraction}`), scale: fraction.length };
}

/** units / 10^scale as a decimal string with no trailing zeros ("17.55", "12"). */
function formatDecimal(units: bigint, scale: number): string {
  if (scale === 0) return units.toString();
  const digits = units.toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/** A dollar price in whole cents ("0.02" → 2), or null when it is not a whole number of cents in the stepper's range. */
export function centsOf(usd: string): number | null {
  let value: { units: bigint; scale: number };
  try {
    value = parseDecimal(usd);
  } catch {
    return null;
  }
  const hundredths = value.scale <= 2 ? value.units * 10n ** BigInt(2 - value.scale) : null;
  if (hundredths === null) {
    const unit = 10n ** BigInt(value.scale - 2);
    if (value.units % unit !== 0n) return null;
    return clampOrNull(Number(value.units / unit));
  }
  return clampOrNull(Number(hundredths));
}

function clampOrNull(cents: number): number | null {
  return cents >= PRICE_CENTS.min && cents <= PRICE_CENTS.max ? cents : null;
}

/** Whole cents as a dollar decimal: 2 → "0.02", 150 → "1.50". Always two fraction digits, like a price tag. */
export function usdOfCents(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new Error(`not a number of cents: ${cents}`);
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** One press of the stepper: `direction` 1 raises, -1 lowers, never past the range. */
export function stepCents(cents: number, direction: 1 | -1): number {
  return Math.min(PRICE_CENTS.max, Math.max(PRICE_CENTS.min, cents + direction * PRICE_CENTS.step));
}

/**
 * The token amount a buyer pays for a dollar price at a rate of `perUsd` tokens per dollar, rounded half up to
 * `maxDecimals` fraction digits: tokenAmountForUsd("0.03", "585") → "17.55".
 */
export function tokenAmountForUsd(usd: string, perUsd: string, maxDecimals = 4): string {
  const price = parseDecimal(usd);
  const rate = parseDecimal(perUsd);
  let units = price.units * rate.units;
  let scale = price.scale + rate.scale;
  if (scale > maxDecimals) {
    const unit = 10n ** BigInt(scale - maxDecimals);
    units = (units + unit / 2n) / unit;
    scale = maxDecimals;
  }
  return formatDecimal(units, scale);
}

/** The settle-time stats the seller section draws (SETTLE_SECONDS of lib/home-content.ts). */
export interface SettleStats {
  min: number;
  max: number;
  median: number;
  payments: number;
}

export interface SettleScale {
  /** The axis ends at this many seconds: the slowest payment rounded up to the next 5 s. */
  axisMax: number;
  /** Where the range starts and how wide it is, in percent of the axis. */
  start: number;
  width: number;
  /** Where the median sits, in percent of the axis. */
  median: number;
  /** Axis labels in seconds, every 5 s from 0. */
  ticks: number[];
  /** The numbers the sentence shows, in whole seconds ("4 to 14 s, median 11 s"). */
  rounded: { min: number; max: number; median: number };
}

/** Positions of the settle-time bar: the range from the fastest to the slowest payment and the median tick. */
export function settleScale(stats: SettleStats): SettleScale {
  if (!(stats.min >= 0 && stats.min <= stats.median && stats.median <= stats.max)) throw new Error("settle stats out of order");
  const axisMax = Math.max(5, Math.ceil(stats.max / 5) * 5);
  const pct = (seconds: number) => Math.round((seconds / axisMax) * 1000) / 10;
  return {
    axisMax,
    start: pct(stats.min),
    width: Math.round((pct(stats.max) - pct(stats.min)) * 10) / 10,
    median: pct(stats.median),
    ticks: Array.from({ length: axisMax / 5 + 1 }, (_, i) => i * 5),
    rounded: { min: Math.round(stats.min), max: Math.round(stats.max), median: Math.round(stats.median) },
  };
}
