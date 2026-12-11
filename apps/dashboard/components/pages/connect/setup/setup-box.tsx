"use client";

import * as React from "react";
import { CornerDownRight, KeyRound } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConnectWarning } from "@/lib/connect-config";
import { FIELD_INPUT_ID, isSetupOutput, SETUP_OUTPUTS, type SetupOutput } from "@/lib/connect-form";
import { setupOutputText } from "@/lib/connect-preview";
import { warningText, type ConnectText } from "@/lib/connect-text";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { cn } from "@/lib/utils";
import { CopyButton } from "../copy-button";
import { Note, SEGMENT_ON, type NoteVariant } from "./field";
import { PartHeading } from "./part-heading";
import { CLAUDE_CODE, DEFAULT_TOOL_PINS } from "./program-text";
import { summaryRows } from "./summary";
import type { ConnectFormState } from "./use-connect-form";

/** The id of the box: the header's "Start the setup" lands above it on small screens. */
export const BOX_ID = "setup-box";

const WARNING_VARIANT: Record<ConnectWarning["level"], NoteVariant> = {
  danger: "destructive",
  warning: "warning",
  info: "default",
};

/** The name of each output in the app choice. */
export const outputName = (output: SetupOutput, t: ConnectText): string =>
  output === "claude" ? CLAUDE_CODE : t.box.apps[output];

export interface SetupBoxProps {
  f: ConnectFormState;
  t: ConnectText;
  /** Put the cursor in a field (opening the setup details first when it lives there). */
  onFocusField: (id: string) => void;
}

/**
 * Part 3, the one box to copy: which AI app, the four limits in plain words, and one big Copy. While something is
 * missing the Copy gives way to "Still needed", each a button to its field; notes about the setup follow. The text
 * itself waits in the setup details, so the box shows no program text.
 */
export function SetupBox({ f, t, onFocusField }: SetupBoxProps) {
  const { lang } = useI18n();
  const settings = f.form.settings;
  const text = settings ? setupOutputText(f.output, settings) : null;
  const rows = summaryRows(f, t, lang);
  const notes = f.form.warnings.filter((w) => !w.output);
  const tryIt = f.usingListed && f.start.preset.gatewayId === PUBLIC_TEST_GATEWAY.id;

  let action: React.ReactNode;
  if (!settings) {
    action = (
      <div className="rounded-xl border border-dashed border-warning/50 p-4">
        <p id="setup-needed" className="text-sm font-medium">
          {t.box.needed}
        </p>
        <ul aria-labelledby="setup-needed" className="mt-2.5 flex flex-wrap gap-1.5">
          {f.form.blocking.map((field) => (
            <li key={field}>
              <button
                type="button"
                onClick={() => onFocusField(FIELD_INPUT_ID[field])}
                className="group inline-flex h-8 items-center gap-1.5 rounded-md border border-warning/50 bg-warning/5 px-2.5 text-xs font-medium text-foreground transition-colors duration-micro hover:border-warning hover:bg-warning/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {t.box.fields[field]}
                <CornerDownRight aria-hidden className="h-3 w-3 text-warning transition-transform duration-micro group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  } else if (text === null) {
    // The JSON needs the key file's full path: the field and the command that prints it are in the setup details.
    action = (
      <div className="space-y-3 rounded-xl border border-warning/50 bg-warning/[0.06] p-4">
        <p className="flex items-start gap-2.5 text-pretty text-sm font-medium">
          <KeyRound aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          {t.box.jsonKey.title}
        </p>
        <p className="text-pretty text-xs leading-relaxed text-muted-foreground">{t.box.jsonKey.hint}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => onFocusField(FIELD_INPUT_ID.keyFile)}>
          {t.details.keyPath.label}
          <CornerDownRight aria-hidden className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  } else {
    action = (
      <div className="space-y-3">
        <CopyButton
          key={f.output}
          text={text}
          label={t.box.copyLabels[f.output]}
          copyText={t.box.copy}
          copiedText={t.box.copied}
          size="lg"
          className="h-12 w-full text-base"
        />
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
          {t.box.then[f.output]}
          {tryIt && <span className="mt-1 block text-foreground">{t.box.tryIt}</span>}
        </p>
      </div>
    );
  }

  return (
    <section id={BOX_ID} aria-labelledby="setup-box-title" className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <PartHeading n={3} id="setup-box-title" title={t.steps.copy.title} />

      <ToggleGroup
        type="single"
        value={f.output}
        onValueChange={(v) => isSetupOutput(v) && f.setOutput(v)}
        aria-label={t.box.appLabel}
        className="mt-5 flex w-full flex-nowrap"
      >
        {SETUP_OUTPUTS.map((o) => (
          <ToggleGroupItem key={o} value={o} className={cn("h-9 flex-1 basis-auto px-2 text-xs sm:text-[13px]", SEGMENT_ON)}>
            {outputName(o, t)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <dl aria-label={t.box.summaryLabel} className="mt-5 divide-y divide-border/70 rounded-xl border border-border">
        {rows.map((row) => (
          <div key={row.key} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="min-w-0 text-pretty text-sm text-muted-foreground">{row.label}</dt>
            <dd className={cn("text-right", row.amount ? "shrink-0 whitespace-nowrap" : "min-w-0 max-w-[60%]")}>
              <span
                lang={row.program ? "en" : undefined}
                className={cn("block text-sm font-medium [overflow-wrap:anywhere]", row.program && "font-mono text-xs", row.value === null && "text-warning")}
              >
                {row.value ?? (
                  <>
                    <span aria-hidden>—</span>
                    <span className="sr-only">{t.box.missing}</span>
                  </>
                )}
              </span>
              {row.note && <span className="block text-xs tabular-nums text-muted-foreground">{row.note}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div aria-live="polite" className="mt-5 space-y-3">
        {action}
        {settings &&
          notes.map((w) => (
            <Note key={w.code} variant={WARNING_VARIANT[w.level]}>
              {warningText(w, t, DEFAULT_TOOL_PINS)}
            </Note>
          ))}
      </div>
    </section>
  );
}
