"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtcTime } from "@/lib/format-date";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { checksSummaryText } from "@/lib/tools-checks-view";
import { cn } from "@/lib/utils";
import { useLiveReport } from "../live-report";

/**
 * The result of the live checks in one sentence (a polite live region), when they ran, and "Check again".
 * The button stays focusable while a request is on its way (aria-disabled), so keyboard focus never drops.
 */
export function CheckSummary({ t }: { t: ToolsDictionary["checks"] }) {
  const { report, failed, busy, reload } = useLiveReport();
  const summary = report ? checksSummaryText(report.checks, t.summary) : failed ? t.failedLoad : t.loading;
  const time = report?.checkedAt ? formatUtcTime(report.checkedAt) : null;

  return (
    <div aria-busy={busy} className="flex flex-col items-start gap-3 lg:items-end lg:text-right">
      <p role="status" aria-live="polite" aria-atomic="true" className="text-pretty text-lg font-medium text-foreground">
        {summary}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {report?.checkedAt && time && (
          <p className="font-mono text-label text-muted-foreground">
            <time key={report.checkedAt} dateTime={report.checkedAt} className="-mx-1 rounded px-1 motion-safe:animate-line-flash">
              {format(t.checkedAt, { time })}
            </time>
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-disabled={busy}
          onClick={() => {
            if (!busy) reload();
          }}
          className={cn("gap-1.5", busy && "cursor-progress opacity-70")}
        >
          <RotateCw aria-hidden className={cn("h-3.5 w-3.5", busy && "motion-safe:animate-spin")} />
          {t.refresh}
        </Button>
      </div>
    </div>
  );
}
