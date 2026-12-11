"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { Check, X } from "lucide-react";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export interface LogItem {
  seq: number;
  /** The tool, in plain words ("CSPR price"). */
  tool: string;
  seller: string;
  paid: boolean;
  /** "Paid 5.85 WCSPR" or "Blocked: over your per-call limit", in the page language. */
  summary: string;
}

export interface SessionLogProps {
  title: string;
  empty: string;
  /** Newest first. */
  items: readonly LogItem[];
  className?: string;
}

/**
 * What happened, newest first: one line per call in plain words (paid, or blocked and by which limit). The list
 * is a polite live region (role="log"), so
 * a screen reader hears each outcome as it lands; it scrolls, and takes keyboard focus to do so.
 */
export function SessionLog({ title, empty, items, className }: SessionLogProps) {
  const titleId = React.useId();
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <p id={titleId} className="px-5 pt-4 text-xs font-medium text-stage-muted sm:px-6">
        {title}
      </p>
      <div
        role="log"
        aria-labelledby={titleId}
        // A scrolling region must be reachable from the keyboard.
        tabIndex={0}
        className="mt-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6"
      >
        {items.length === 0 ? (
          <p className="py-2 text-sm text-stage-muted">{empty}</p>
        ) : (
          <ol className="divide-y divide-stage-border">
            {items.map((item, i) => (
              <m.li
                key={item.seq}
                initial={{ opacity: 0, y: -8 }}
                // Older lines step back a little; 0.8 keeps even the muted text above 4.5:1 on the stage.
                animate={{ opacity: i === 0 ? 1 : 0.8, y: 0 }}
                transition={{ duration: DURATION.base, ease: EASE.out }}
                className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 py-2.5"
              >
                {item.paid ? (
                  <Check aria-hidden className="mt-0.5 h-4 w-4 text-primary" strokeWidth={2.5} />
                ) : (
                  <X aria-hidden className="mt-0.5 h-4 w-4 text-warning" strokeWidth={2.5} />
                )}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-[13px] leading-5">
                    <span className="min-w-0">
                      <span className="text-stage-foreground">{item.tool}</span>
                      <span className="text-stage-muted"> · {item.seller}</span>
                    </span>
                    <span className={cn("font-medium", item.paid ? "text-primary" : "text-warning")}>{item.summary}</span>
                  </p>
                </div>
              </m.li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
