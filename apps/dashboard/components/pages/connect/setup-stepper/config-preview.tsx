"use client";

import * as React from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { richFormat } from "@/components/i18n/rich-format";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fullPathCommand } from "@/lib/connect-config";
import { isSetupOutput, SETUP_OUTPUTS, type ConnectStepId, type SetupOutput } from "@/lib/connect-form";
import { setupOutputText } from "@/lib/connect-preview";
import type { ConnectText } from "@/lib/connect-text";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";
import { CommandChip } from "../command-chip";
import { CopyAction } from "../copy-action";
import { CodeLines } from "./code-lines";
import { inlineCode, Note } from "./field";
import { OUTPUT_FILE } from "./program-text";
import { SetupStatus, type JumpTo } from "./setup-status";
import { outputName } from "./steps/client-step";
import type { ConnectFormState } from "./use-connect-form";

/** The id of the preview: "Skip to your setup" and "Go to your setup" move the focus to it. */
export const PREVIEW_ID = "setup-preview";

/** Below lg the setup shows this much (15rem) until "Show the whole setup". */
const CLAMP_PX = 240;

export interface ConfigPreviewProps {
  f: ConnectFormState;
  t: ConnectText;
  /** The step whose lines are marked: the one pointed at in the step list, else the open one. */
  markStep: ConnectStepId;
  onJump: JumpTo;
}

/**
 * The live setup beside the steps (first, and collapsible, below lg): a stage terminal with one tab per output,
 * the setup as numbered lines that flash where a change landed, and a Copy that turns into a check. Under it, the
 * state line (SetupStatus). Sticky from lg, so every change is seen where it lands.
 */
export function ConfigPreview({ f, t, markStep, onJump }: ConfigPreviewProps) {
  const settings = f.form.settings;
  const text = settings ? setupOutputText(f.output, settings) : null;
  const [expanded, setExpanded] = React.useState(false);
  const [clampable, setClampable] = React.useState(false);
  const contentRef = React.useRef<HTMLDivElement>(null);

  // Offer "Show the whole setup" only when the setup is taller than the clamp.
  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) {
      setClampable(false);
      return;
    }
    const measure = () => setClampable(text !== null && el.scrollHeight > CLAMP_PX + 16);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, f.output]);

  const copyLabel = { claude: t.setup.claude.copyLabel, json: t.setup.json.copyLabel, shell: t.setup.shell.copyLabel }[f.output];
  const bodyId = "setup-preview-body";

  return (
    <section
      id={PREVIEW_ID}
      aria-labelledby="setup-preview-title"
      tabIndex={-1}
      className="scroll-mt-24 space-y-4 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      <div className="dark stage overflow-hidden rounded-2xl border border-stage-border shadow-[0_30px_80px_-40px_rgba(0,0,0,0.65)] ring-1 ring-border dark:ring-0">
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-stage-border py-2 pl-4 pr-2">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h3 id="setup-preview-title" className="text-sm font-semibold tracking-tight">
              {t.setup.title}
            </h3>
            <span lang="en" className="truncate font-mono text-[11px] text-stage-muted">
              {OUTPUT_FILE[f.output]}
            </span>
          </div>
          {text !== null && <CopyAction key={f.output} text={text} label={copyLabel} copyText={t.preview.copy} copiedText={t.preview.copied} />}
        </div>

        <Tabs value={f.output} onValueChange={(v) => isSetupOutput(v) && f.setOutput(v)}>
          <div className="border-b border-stage-border p-2">
            <TabsList aria-label={t.setup.tabs.label} className="grid h-auto w-full grid-cols-3 border-stage-border bg-white/[0.03]">
              {SETUP_OUTPUTS.map((o) => (
                <TabsTrigger key={o} value={o} className="h-auto min-h-8 justify-center whitespace-normal px-2 py-1 text-center text-xs leading-tight">
                  {outputName(o, t)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {SETUP_OUTPUTS.map((o) => (
            <TabsContent
              key={o}
              value={o}
              className={cn(
                "relative mt-0 rounded-none focus-visible:ring-inset focus-visible:ring-offset-0",
                clampable && !expanded && "max-h-[15rem] overflow-hidden",
                "lg:max-h-[min(50vh,30rem)] lg:overflow-y-auto lg:overscroll-contain",
              )}
            >
              <div ref={o === f.output ? contentRef : undefined} id={o === f.output ? bodyId : undefined}>
                <OutputBody output={o} f={f} t={t} text={text} markStep={markStep} onJump={onJump} />
              </div>
              {clampable && !expanded && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-stage to-transparent lg:hidden" />
              )}
            </TabsContent>
          ))}
        </Tabs>

        {clampable && (
          <div className="border-t border-stage-border p-1.5 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={() => setExpanded((x) => !x)}
              className="w-full text-stage-muted hover:bg-white/[0.06] hover:text-stage-foreground"
            >
              {expanded ? t.preview.collapse : t.preview.expand}
              <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform duration-short", expanded && "rotate-180")} />
            </Button>
          </div>
        )}
      </div>

      <SetupStatus f={f} t={t} onJump={onJump} />
    </section>
  );
}

/** What one tab shows: the setup's lines, the JSON's key-path note, or a quiet placeholder while fields are missing. */
function OutputBody({
  output,
  f,
  t,
  text,
  markStep,
  onJump,
}: {
  output: SetupOutput;
  f: ConnectFormState;
  t: ConnectText;
  text: string | null;
  markStep: ConnectStepId;
  onJump: JumpTo;
}) {
  const settings = f.form.settings;
  if (!settings) return <EmptySetup text={t.preview.empty} />;
  if (text === null) {
    // The JSON waits for a full key path: say how to get it, and offer the way to the Key step.
    const command = fullPathCommand(settings.keyPath);
    return (
      <div className="space-y-3 p-4">
        <Note variant="warning" title={t.setup.json.keyTitle}>
          {command ? richFormat(t.setup.json.keyNoteHome, { command }, { code: inlineCode }) : t.setup.json.keyNoteOther}
        </Note>
        {command && <CommandChip command={command} copyLabel={t.setup.json.pathCopyLabel} copyText={t.preview.copy} copiedText={t.preview.copied} />}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onJump("key", "key-path")}>
          {format(t.preview.goTo, { step: t.steps.key.label })}
          <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  return <CodeLines key={output} text={text} settings={settings} markStep={markStep} />;
}

/** Ghost lines where the setup will be, and one sentence. */
function EmptySetup({ text }: { text: string }) {
  return (
    <div className="space-y-5 px-4 py-6">
      <div aria-hidden className="space-y-2.5">
        {[62, 88, 74, 92, 80, 56].map((w, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-5 text-right font-mono text-[11px] text-white/25">{i + 1}</span>
            <span className="h-2 rounded-full bg-white/[0.07]" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
      <p className="max-w-[40ch] text-pretty text-sm leading-relaxed text-stage-muted">{text}</p>
    </div>
  );
}
