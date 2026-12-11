/**
 * The one way the site writes a date or a time: always in UTC, so the server
 * render and every visitor read the same text ("11 Dec 2026, 02:28 UTC").
 * Each function returns null for a value that is not a date. Dates take the
 * page's language ("11 Dec 2026" in English, "11 Ara 2026" in Turkish); the
 * time is the same in both ("09:05 UTC").
 */

/** The site's languages (the same values as lib/i18n's Lang); English is the default. */
export type DateLang = "en" | "tr";

const MONTHS: Record<DateLang, readonly string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  tr: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
};

function readDate(iso: string): Date | null {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? new Date(time) : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-11T00:59:13.181Z" → "11 Dec 2026" ("11 Ara 2026" in Turkish). */
export function formatUtcDate(iso: string, lang: DateLang = "en"): string | null {
  const d = readDate(iso);
  return d && `${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "2026-12-11T09:05:59Z" → "09:05 UTC". */
export function formatUtcTime(iso: string): string | null {
  const d = readDate(iso);
  return d && `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "2026-12-11T02:28:41Z" → "11 Dec 2026, 02:28 UTC" ("11 Ara 2026, 02:28 UTC" in Turkish). */
export function formatUtcDateTime(iso: string, lang: DateLang = "en"): string | null {
  const date = formatUtcDate(iso, lang);
  return date && `${date}, ${formatUtcTime(iso)}`;
}
