/**
 * Token amounts as /tools shows them: a number for NumberTicker and a raw amount cut at its decimal point.
 * Pure and import-free, so client components (the price table) can use it without pulling server code.
 */

/** A number for NumberTicker: its value and how many fraction digits the exact decimal had. */
export interface TickerValue {
  value: number;
  decimals: number;
}

/** "5.85" → { value: 5.85, decimals: 2 }, "1" → { value: 1, decimals: 0 }; null for anything that is not a plain decimal. */
export function tickerValue(decimal: string): TickerValue | null {
  const match = /^(\d{1,15})(?:\.(\d{1,12}))?$/.exec(decimal);
  if (!match) return null;
  return { value: Number(decimal), decimals: match[2]?.length ?? 0 };
}

/**
 * A raw amount cut where the token's decimal point falls, digits unchanged: ("5850000000", 9) →
 * { whole: "5", fraction: "850000000" }, ("500000000", 9) → { whole: "", fraction: "500000000" }. Null when
 * it is not plain digits, or when the point would fall before its first digit (the amount would need zeros
 * the 402 does not write), so the page never marks a point in the wrong place.
 */
export function splitRaw(raw: string, decimals: number): { whole: string; fraction: string } | null {
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(decimals) || decimals < 0 || raw.length < decimals) return null;
  const cut = raw.length - decimals;
  return { whole: raw.slice(0, cut), fraction: raw.slice(cut) };
}
