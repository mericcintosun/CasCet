/**
 * Token amounts as the limits playground shows them and reads them back, in the page's language: the Turkish
 * page writes and accepts "5,85", the English one "5.85". The simulator itself only sees raw units
 * (scenario.ts toRawUnits); these helpers sit between the two and never round a digit away.
 */
import type { Lang } from "../i18n/config";
import { parseLimitAmount, toWholeUnits } from "./scenario";

/** The decimal separator of a language, as Intl writes it ("." in English, "," in Turkish). */
export function decimalSeparator(lang: Lang): string {
  return new Intl.NumberFormat(lang).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

/** "5.85" whole tokens → "5,85" on the Turkish page. Exact: only the separator changes, no grouping is added. */
export function showAmount(whole: string, lang: Lang): string {
  return whole.replace(".", decimalSeparator(lang));
}

/** An amount with its token symbol: "5,85 WCSPR". */
export function showPrice(whole: string, symbol: string, lang: Lang): string {
  return `${showAmount(whole, lang)} ${symbol}`;
}

/**
 * What the visitor typed into a budget field (" 12 ", "5,85", "5.85") → whole tokens ("5.85"), or null when it
 * is not a budget the bridge would start with: not a number, more than 9 decimals, zero, or a value with two
 * separators. Either separator is read as the decimal one, whatever the page language.
 */
export function readTypedAmount(text: string): string | null {
  const parts = text.trim().split(/[.,]/);
  if (parts.length > 2) return null;
  const raw = parseLimitAmount(parts.join("."));
  return raw === null ? null : toWholeUnits(raw);
}

/** Digits after the point of a number written in plain decimal notation (a slider step: 0.5 → 1). */
function decimalsOf(n: number): number {
  return (String(n).split(".")[1] ?? "").length;
}

/** A slider position → whole tokens, without floating-point noise: 12.5 → "12.5", 0.30000000000000004 → "0.3" (step 0.1). */
export function sliderAmount(value: number, step: number): string {
  return String(Number(value.toFixed(decimalsOf(step))));
}

/** Digits after the point of a whole-token amount ("5.85" → 2, "12" → 0): a counter keeps them while it counts. */
export function fractionDigits(whole: string): number {
  return (whole.split(".")[1] ?? "").length;
}
