"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { useI18n } from "@/components/i18n/i18n-provider";
import { TypedTerminal } from "@/components/motion/typed-terminal";
import type { SessionLine } from "@/lib/home-session";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export interface TryPlaybackProps {
  /** The terminal's title ("agent session · Casper testnet"). */
  title: string;
  /** homeView(...).try.session.lines: the session, each line tagged with its step. Stable (server data). */
  lines: readonly SessionLine[];
  /** progress[i] = how far each step is played (0..1) while line i shows (sessionStepProgress, built on the server). */
  progress: readonly (readonly number[])[];
  /** The three steps under the terminal, in order. */
  steps: readonly { title: string; body: string }[];
  /** Accessible name of the step list. */
  stepsLabel: string;
}

/**
 * The "Try it on testnet" demo: the agent session types itself out in the terminal while the three steps under it
 * fill in step with the playback, so the steps are the demo, not a list beside it. The server HTML is the finished
 * session with every step complete; reduced motion keeps it that way. Replay sits on the terminal.
 */
export function TryPlayback({ title, lines, progress: progressByLine, steps, stepsLabel }: TryPlaybackProps) {
  const { ui } = useI18n();
  const [line, setLine] = React.useState(lines.length - 1);
  const progress = progressByLine[line] ?? steps.map(() => 1);
  const active = lines[line]?.step ?? steps.length - 1;

  return (
    <div>
      <TypedTerminal title={title} lines={lines} replayLabel={ui.replay} onLine={setLine} />
      <ol aria-label={stepsLabel} className="mt-6 grid gap-5 sm:grid-cols-3 sm:gap-6">
        {steps.map((step, i) => (
          <li key={i} aria-current={i === active ? "step" : undefined} className="group">
            <div aria-hidden className="h-0.5 overflow-hidden rounded-full bg-border">
              <m.div
                className="h-full origin-left rounded-full bg-primary"
                initial={false}
                animate={{ scaleX: progress[i] }}
                transition={{ duration: DURATION.base, ease: EASE.standard }}
              />
            </div>
            <h3
              className={cn(
                "mt-3 text-[15px] font-medium transition-colors duration-base",
                i === active ? "text-foreground" : progress[i] === 1 ? "text-foreground/85" : "text-muted-foreground",
              )}
            >
              {step.title}
            </h3>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
