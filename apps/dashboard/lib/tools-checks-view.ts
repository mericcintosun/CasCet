import type { ToolsDictionary } from "./i18n/en/tools";
import { format } from "./i18n/format";
import type { CheckState } from "./status";

/**
 * The live-checks summary in the page's language, for the client "Live checks" panel on /tools. Client-safe:
 * only type imports besides format(), so lib/status.ts (server code) never reaches the browser bundle.
 */

/** One sentence about the results: "All 5 checks pass." or "4 of 5 checks pass, 1 not checked." */
export function checksSummaryText(checks: readonly { state: CheckState }[], summary: ToolsDictionary["checks"]["summary"]): string {
  const total = checks.length;
  if (total === 0) return summary.none;
  const count = (state: CheckState) => checks.filter((c) => c.state === state).length;
  const up = count("up");
  if (up === total) return format(summary.allPass, { total });
  const parts = [format(summary.partial, { up, total })];
  const down = count("down");
  const degraded = count("degraded");
  const skipped = count("skipped");
  if (down > 0) parts.push(format(down === 1 ? summary.failOne : summary.failMany, { n: down }));
  if (degraded > 0) parts.push(format(summary.warning, { n: degraded }));
  if (skipped > 0) parts.push(format(summary.skipped, { n: skipped }));
  return `${parts.join(", ")}.`;
}

