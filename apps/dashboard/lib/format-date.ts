/**
 * The one way the site writes a date or a time: always in UTC, so the server
 * render and every visitor read the same text ("11 Dec 2026, 02:28 UTC").
 * Each function returns null for a value that is not a date.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function readDate(iso: string): Date | null {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? new Date(time) : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-11T00:59:13.181Z" → "11 Dec 2026". */
export function formatUtcDate(iso: string): string | null {
  const d = readDate(iso);
  return d && `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "2026-12-11T09:05:59Z" → "09:05 UTC". */
export function formatUtcTime(iso: string): string | null {
  const d = readDate(iso);
  return d && `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "2026-12-11T02:28:41Z" → "11 Dec 2026, 02:28 UTC". */
export function formatUtcDateTime(iso: string): string | null {
  const date = formatUtcDate(iso);
  return date && `${date}, ${formatUtcTime(iso)}`;
}
