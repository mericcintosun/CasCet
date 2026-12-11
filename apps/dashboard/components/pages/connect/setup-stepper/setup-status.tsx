"use client";

import * as React from "react";
import { ArrowRight, CornerDownRight, Info } from "lucide-react";
import { HoverPopover } from "@/components/shared/hover-popover";
import { Button } from "@/components/ui/button";
import { CLI_SPEC, jsonKeyPathNote, type ConnectWarning } from "@/lib/connect-config";
import { FIELD_INPUT_ID, FIELD_STEP, WARNING_INPUT_ID, WARNING_STEP, type ConnectStepId } from "@/lib/connect-form";
import { warningText, type ConnectText } from "@/lib/connect-text";
import { format } from "@/lib/i18n/format";
import { Note, type NoteVariant } from "./field";
import { DEFAULT_TOOL_PINS } from "./program-text";
import type { ConnectFormState } from "./use-connect-form";

const WARNING_VARIANT: Record<ConnectWarning["level"], NoteVariant> = {
  danger: "destructive",
  warning: "warning",
  info: "default",
};

export type JumpTo = (step: ConnectStepId, focusId: string | null) => void;

/**
 * The state line under the setup: what is still missing (each a link into its step), the warnings of a setup
 * that runs (each with a way to its step), or "Your limits are set". Then the version pin and what the limits
 * are not, one press away.
 */
export function SetupStatus({ f, t, onJump }: { f: ConnectFormState; t: ConnectText; onJump: JumpTo }) {
  const { form, output } = f;
  const settings = form.settings;
  const goTo = (step: ConnectStepId) => format(t.preview.goTo, { step: t.steps[step].label });

  let status: React.ReactNode = null;
  if (!settings) {
    status = (
      <div className="rounded-xl border border-dashed border-border p-4">
        <p className="text-sm font-medium">{t.setup.fill.title}</p>
        <p id="setup-needed" className="mt-1.5 text-xs text-muted-foreground">
          {t.setup.fill.stillNeeded}
        </p>
        <ul aria-labelledby="setup-needed" className="mt-2 flex flex-wrap gap-1.5">
          {form.blocking.map((field) => (
            <li key={field}>
              <button
                type="button"
                onClick={() => onJump(FIELD_STEP[field], FIELD_INPUT_ID[field])}
                className="group inline-flex h-7 items-center gap-1 rounded-md border border-warning/50 bg-warning/5 px-2.5 text-xs font-medium text-warning transition-colors duration-micro hover:border-warning hover:bg-warning/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {t.setup.fill.fields[field]}
                <CornerDownRight aria-hidden className="h-3 w-3 opacity-70 transition-transform duration-micro group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
        {(form.missingSellers || form.missingAssets || form.missingLimits) && (
          <p className="mt-3 text-pretty text-xs leading-relaxed text-muted-foreground">{t.setup.fill.cannotStart}</p>
        )}
      </div>
    );
  } else {
    // The JSON's own key-path warning is shown in its tab, in place of the JSON.
    const warnings = form.warnings.filter((w) => !w.output);
    const outputReady = output !== "json" || jsonKeyPathNote(settings.keyPath) === null;
    if (warnings.length > 0) {
      status = warnings.map((w) => (
        <Note
          key={w.code}
          variant={WARNING_VARIANT[w.level]}
          action={
            <Button type="button" variant="link" size="sm" className="h-auto gap-1 p-0 text-xs" onClick={() => onJump(WARNING_STEP[w.code], WARNING_INPUT_ID[w.code])}>
              {goTo(WARNING_STEP[w.code])}
              <ArrowRight aria-hidden className="h-3 w-3" />
            </Button>
          }
        >
          {warningText(w, t, DEFAULT_TOOL_PINS)}
        </Note>
      ));
    } else if (f.assured && outputReady) {
      status = (
        <Note variant="success" title={t.setup.ready.title}>
          {t.setup.ready.body}
        </Note>
      );
    }
  }

  return (
    <div className="space-y-3">
      <div aria-live="polite" className="space-y-2.5">
        {status}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1">
        <p className="text-pretty text-xs leading-relaxed text-muted-foreground">{format(t.setup.pinNote, { version: CLI_SPEC })}</p>
        <HoverPopover
          trigger={
            <>
              <Info aria-hidden className="h-3.5 w-3.5" />
              {t.setup.honest.title}
            </>
          }
          side="top"
          align="end"
          triggerClassName="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 transition-colors duration-micro hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=open]:text-foreground"
          contentClassName="w-80"
        >
          <p className="font-medium text-foreground">{t.setup.honest.title}</p>
          <ul className="mt-2 space-y-2 text-pretty leading-relaxed text-muted-foreground">
            {[t.setup.honest.items.bridge, t.setup.honest.items.session, t.setup.honest.items.ceiling].map((line) => (
              <li key={line} className="flex gap-2.5">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </HoverPopover>
      </div>
    </div>
  );
}
