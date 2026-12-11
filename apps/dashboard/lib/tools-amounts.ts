/**
 * Amounts as /tools and the home page count them in: a number for NumberTicker. Pure and import-free, so
 * client components can use it without pulling server code.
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
