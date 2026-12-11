"use client";

import * as React from "react";
import { Switch } from "@/components/ui/switch";
import type { GateMark } from "@/lib/playground/session";
import { cn } from "@/lib/utils";
import { GateRing } from "./gate-ring";

export interface LimitRowProps {
  title: string;
  /** The bridge's environment variable for this limit (program text, English). */
  env: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  /** The switch's accessible name ("Check “Who it may pay”"). */
  switchLabel: string;
  /** This limit's gate on the track: the row's ring lights with it. */
  mark: GateMark;
  /** Under the control: what the limit does, or why it lets everything through (warn). */
  note: { text: string; warn: boolean };
  titleId: string;
  noteId: string;
  /** The control that sets the limit (a toggle group or an amount field). */
  children: React.ReactNode;
}

/**
 * One of the four limits in the "Your limits" column: its gate ring, title and env var, an on/off switch, the
 * control, and a note. The row tints amber while its gate holds the refusal of the call on the track. The note is
 * a polite live region: switching a limit off or emptying a list says what that means.
 */
export function LimitRow({ title, env, on, onToggle, switchLabel, mark, note, titleId, noteId, children }: LimitRowProps) {
  return (
    <li
      className={cn(
        "-mx-5 px-5 py-5 transition-colors duration-base first:pt-4 last:pb-4 sm:-mx-6 sm:px-6",
        mark === "refuse" && "bg-warning/[0.07]",
      )}
    >
      <div role="group" aria-labelledby={titleId} className="flex gap-3.5">
        <GateRing mark={mark} size="sm" className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p id={titleId} className="text-[15px] font-medium leading-6 text-foreground">
                {title}
              </p>
              <code lang="en" className="block break-all font-mono text-[11px] leading-4 text-muted-foreground">
                {env}
              </code>
            </div>
            <Switch checked={on} onCheckedChange={onToggle} aria-label={switchLabel} className="mt-1" />
          </div>
          <div className={cn("mt-3.5 transition-opacity duration-short", !on && "opacity-45")}>{children}</div>
          <p
            id={noteId}
            aria-live="polite"
            className={cn("mt-2.5 min-h-10 text-pretty text-[13px] leading-5", note.warn ? "text-warning" : "text-muted-foreground")}
          >
            {note.text}
          </p>
        </div>
      </div>
    </li>
  );
}
