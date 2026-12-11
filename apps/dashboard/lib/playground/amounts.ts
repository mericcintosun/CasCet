/** Money as the limits playground writes it, in the page's language. */
import type { Lang } from "../i18n/config";

/** US cents → dollars: 2 → "$0.02", 125 → "$1.25"; with a decimal comma on the Turkish page ("$0,02"), like /tools. */
export function showDollars(cents: number, lang: Lang): string {
  const text = (cents / 100).toFixed(2);
  return `$${lang === "tr" ? text.replace(".", ",") : text}`;
}
