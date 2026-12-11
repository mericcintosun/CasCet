"use client";

import * as React from "react";
import type { GateMark } from "@/lib/playground/session";
import { cn } from "@/lib/utils";
import { GateRing } from "./gate-ring";

export interface LimitRowProps {
  title: string;
  /** The limit's value when it is an amount ("$0.02"), written beside the title. */
  value?: string;
  /** This limit's check on the track: the row's ring lights with it. */
  mark: GateMark;
  /** Under the control: what the limit does, or a warning (nothing picked). */
  note: { text: string; warn: boolean };
  titleId: string;
  noteId: string;
  /** The control that sets the limit (a group of chips or a slider). */
  children: React.ReactNode;
}

/**
 * One of the four limits in the "Your limits" column: its ring, its title (with the amount, for a budget), the
 * control and one line about it. The row tints amber while its check blocks the call on the track. The note is a
 * polite live region: emptying a list says what that means.
 */
export function LimitRow({ title, value, mark, note, titleId, noteId, children }: LimitRowProps) {
  return (
    <li
      className={cn(
        "-mx-5 px-5 py-5 transition-colors duration-base first:pt-4 sm:-mx-6 sm:px-6 lg:py-6",
        mark === "refuse" && "bg-warning/[0.07]",
      )}
    >
      <div role="group" aria-labelledby={titleId} className="flex gap-3.5">
        <GateRing mark={mark} size="sm" className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-4">
            <p id={titleId} className="min-w-0 text-[15px] font-medium leading-6 text-foreground">
              {title}
            </p>
            {value && (
              <span aria-hidden className="shrink-0 font-mono text-[15px] tabular-nums leading-6 text-foreground">
                {value}
              </span>
            )}
          </div>
          <div className="mt-3">{children}</div>
          <p
            id={noteId}
            aria-live="polite"
            className={cn("mt-2.5 text-pretty text-[13px] leading-5", note.warn ? "text-warning" : "text-muted-foreground")}
          >
            {note.text}
          </p>
        </div>
      </div>
    </li>
  );
}
