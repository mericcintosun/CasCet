"use client";

import * as React from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FLOW_SCENARIOS, type FlowScenario } from "@/lib/flow/timeline";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";

export interface FlowControlsProps {
  scenario: FlowScenario;
  onScenario: (scenario: FlowScenario) => void;
  /** Something plays or will play on its own: the button pauses it; otherwise it plays. */
  active: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  /** Reduced motion: still frames only, so no play, pause or replay. */
  still: boolean;
  t: FlowDictionary;
  replayLabel: string;
  className?: string;
}

/** Shows only from a 30rem-wide diagram: under it the buttons keep their icon and their accessible name. */
const WIDE_LABEL = "sr-only [@container(min-width:30rem)]:not-sr-only";

const ICON_BUTTON =
  "inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium [@container(min-width:30rem)]:px-2.5 text-stage-muted transition-colors duration-micro hover:bg-white/[0.06] hover:text-stage-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]";

/** The stage's header: which call to show (paid or refused), pause or play the auto-play, and replay. */
export function FlowControls({ scenario, onScenario, active, onTogglePlay, onReplay, still, t, replayLabel, className }: FlowControlsProps) {
  const playLabel = active ? t.controls.pause : t.controls.play;
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2", className)}>
      <ToggleGroup
        type="single"
        size="sm"
        value={scenario}
        onValueChange={(value) => value && onScenario(value as FlowScenario)}
        aria-label={t.controls.label}
        className="border-stage-border bg-white/[0.03] p-0.5 [@container(min-width:24rem)]:p-1"
      >
        {FLOW_SCENARIOS.map((id) => (
          <ToggleGroupItem key={id} value={id} className="group gap-2 px-2 [@container(min-width:24rem)]:px-2.5">
            <span
              aria-hidden
              className={cn(
                "hidden h-1.5 w-1.5 rounded-full group-data-[state=on]:bg-current [@container(min-width:24rem)]:block",
                id === "paid" ? "bg-primary" : "bg-warning",
              )}
            />
            {t.controls[id]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {!still && (
        <div className="ml-auto flex items-center [@container(min-width:24rem)]:gap-0.5">
          <button type="button" onClick={onTogglePlay} aria-label={playLabel} className={ICON_BUTTON}>
            {active ? <Pause aria-hidden className="h-3.5 w-3.5" /> : <Play aria-hidden className="h-3.5 w-3.5" />}
            <span className={WIDE_LABEL}>{playLabel}</span>
          </button>
          <button type="button" onClick={onReplay} aria-label={replayLabel} className={ICON_BUTTON}>
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            <span className={WIDE_LABEL}>{replayLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
