/** USD amounts in nano-USD (1 USD = 1e9 nano), exact decimal arithmetic in BigInt. */

export const NANO_PER_USD = 1_000_000_000n;

/** "$0.01" → 10_000_000n. At most 9 decimals; anything else throws. */
export function usdToNano(usd: string): bigint {
  const cleaned = usd.trim().replace(/^\$/, "");
  const match = /^(\d+)(?:\.(\d{1,9}))?$/.exec(cleaned);
  if (!match) throw new Error(`invalid USD amount (expected "$1.23", at most 9 decimals): ${JSON.stringify(usd.slice(0, 40))}`);
  const whole = BigInt(match[1] ?? "0");
  const frac = BigInt((match[2] ?? "").padEnd(9, "0"));
  return whole * NANO_PER_USD + frac;
}

/** 10_000_000n → "$0.01" (at least two decimals, no trailing zeros beyond them). */
export function nanoToUsd(nano: bigint): string {
  const negative = nano < 0n;
  const abs = negative ? -nano : nano;
  const whole = abs / NANO_PER_USD;
  let frac = (abs % NANO_PER_USD).toString().padStart(9, "0").replace(/0+$/, "");
  if (frac.length < 2) frac = frac.padEnd(2, "0");
  return `${negative ? "-" : ""}$${whole}.${frac}`;
}
