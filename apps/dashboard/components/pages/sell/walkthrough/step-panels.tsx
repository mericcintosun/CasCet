"use client";

import * as React from "react";
import { CopyButton } from "@/components/copy-button";
import { TypedTerminal, type TerminalLine } from "@/components/motion/typed-terminal";
import { TERM, TerminalCard } from "@/components/site/terminal-card";
import type { Lang } from "@/lib/i18n/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { SETTLE_TIMES } from "@/lib/sell-content";
import type { PriceConversion } from "@/lib/sell-page";
import { PaidScene } from "./paid-scene";
import { PriceScene } from "./price-scene";
import { StagePanel, type SceneCue } from "./scene-parts";
import { SettleStrip } from "./settle-strip";
import { WrapScene } from "./wrap-scene";

type Steps = SellDictionary["steps"];

/** The terminal line that shows the gateway up and listening: the agent's payment can start then. */
const LISTENING_LINE = 1;

export interface WrapPanelProps {
  t: Steps;
  command: string;
  /** What the gateway prints once it runs (lib/sell-content.ts WRAP_OUTPUT). */
  output: readonly string[];
  replayLabel: string;
  /** A number when the visitor opened this step: its scene plays. */
  cue: SceneCue;
}

/**
 * Wrap: the scene (agent → gateway → server) over the terminal that runs the gateway. The scene follows the
 * terminal: it waits while the command is typed and plays once the gateway prints that it is listening, so the
 * terminal's Replay replays both.
 */
export function WrapPanel({ t, command, output, replayLabel, cue: initialCue }: WrapPanelProps) {
  const [cue, setCue] = React.useState<SceneCue>(initialCue);
  const lines = React.useMemo<TerminalLine[]>(
    () => [{ kind: "input", text: command }, ...output.map((text, i): TerminalLine => ({ kind: "output", text, tone: i === 0 ? "value" : "comment" }))],
    [command, output],
  );
  const onLine = React.useCallback((index: number) => {
    if (index === 0) setCue("idle");
    if (index === LISTENING_LINE) setCue((c) => (typeof c === "number" ? c + 1 : 1));
  }, []);

  return (
    <StagePanel
      label={t.wrap.sceneLabel}
      footer={
        <>
          {/* No window title: the Replay button sits over the header's right side, and on a narrow screen a title
              would run under it (the step's own title already names what runs here). */}
          <TypedTerminal title="" lines={lines} replayLabel={replayLabel} onLine={onLine} cps={34} />
          <div className="mt-3 flex items-center justify-end gap-2.5">
            <span aria-hidden className="text-xs text-stage-muted">
              {t.copyHint}
            </span>
            <CopyButton text={command} label={t.copyLabel} />
          </div>
        </>
      }
    >
      <WrapScene t={t.wrap} cue={cue} />
    </StagePanel>
  );
}

export interface PricePanelProps {
  t: Steps;
  excerpt: string;
  tools: { priced: string; free: string; hidden: string };
  conversion: PriceConversion;
  lang: Lang;
  cue: SceneCue;
}

/** Price: the tools as buyers meet them over the config excerpt that prices them, and the buyers' per-call limit. */
export function PricePanel({ t, excerpt, tools, conversion, lang, cue }: PricePanelProps) {
  return (
    <StagePanel
      label={t.price.sceneLabel}
      footer={
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] md:items-start">
          <TerminalCard title={t.price.codeCaption}>
            <span lang="en">
              {excerpt.split("\n").map((line, i) => (
                <span key={i} className={line.includes('"price"') ? TERM.value : undefined}>
                  {line}
                  {"\n"}
                </span>
              ))}
            </span>
          </TerminalCard>
          <p className="flex gap-2.5 text-pretty text-xs leading-relaxed text-stage-muted">
            <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />
            {t.price.limitNote}
          </p>
        </div>
      }
    >
      <PriceScene t={t.price} tools={tools} conversion={conversion} lang={lang} cue={cue} />
    </StagePanel>
  );
}

export interface PaidPanelProps {
  t: Steps;
  settle: typeof SETTLE_TIMES;
  cue: SceneCue;
}

/** Get paid: the transfer straight to the seller, and how long settling takes. */
export function PaidPanel({ t, settle, cue }: PaidPanelProps) {
  return (
    <StagePanel label={t.paid.sceneLabel} footer={<SettleStrip t={t.paid} settle={settle} play={typeof cue === "number"} />}>
      <PaidScene t={t.paid} cue={cue} />
    </StagePanel>
  );
}
