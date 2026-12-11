"use client";

import { CopyButton } from "@/components/copy-button";
import { LiveDot } from "@/components/shared/live-dot";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { Lang } from "@/lib/i18n/config";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { CHECK_TONE } from "@/lib/tools-health";
import type { CheckRowView, GatewayView } from "@/lib/tools-view";
import { cn } from "@/lib/utils";
import { useLiveReport } from "../live-report";
import { ProgramText } from "../program-text";
import { CommandTabs } from "./command-tabs";

export interface SetupDetailsProps {
  view: GatewayView;
  /** The live checks (empty when /api/status does not check this gateway: then the list is left out). */
  checks: readonly CheckRowView[];
  lang: Lang;
  t: ToolsDictionary["setup"];
}

/**
 * The one disclosure with what only a developer needs, closed by default: the MCP URL to copy, the two
 * requests to run from a terminal, and the live checks behind the status line, each with its state in words.
 * A Radix accordion: Enter or Space toggles it, the content is not rendered while it is closed.
 */
export function SetupDetails({ view, checks, lang, t }: SetupDetailsProps) {
  const titleId = `${view.id}-setup-address`;
  return (
    <Accordion type="single" collapsible className="border-t border-border">
      <AccordionItem value="setup" className="border-0">
        <AccordionTrigger className="rounded-none px-6 py-5 text-base hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-8">
          {t.toggle}
        </AccordionTrigger>
        <AccordionContent className="px-6 pb-8 pr-6 sm:px-8 sm:pr-8">
          <p className="max-w-[60ch] text-pretty text-sm text-muted-foreground">{t.lead}</p>
          <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="min-w-0 space-y-8">
              <div>
                <h4 id={titleId} className="text-sm font-medium text-foreground">
                  {t.address}
                </h4>
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/40 py-1 pl-3 pr-1">
                  <code lang="en" className="min-w-0 flex-1 font-mono text-sm text-foreground">
                    <ProgramText text={view.mcpUrl} />
                  </code>
                  <CopyButton text={view.mcpUrl} label={t.copyAddress} />
                </div>
              </div>
              {checks.length > 0 && <CheckList checks={checks} t={t} />}
            </div>
            {view.commands.length > 0 && (
              <div className="min-w-0">
                <h4 className="text-sm font-medium text-foreground">{t.commandsTitle}</h4>
                <div className="mt-2">
                  <CommandTabs commands={view.commands} label={t.tabsLabel} lang={lang} />
                </div>
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** The live checks: plain name, its state in words with a dot, one plain line each. */
function CheckList({ checks, t }: { checks: readonly CheckRowView[]; t: ToolsDictionary["setup"] }) {
  const { report } = useLiveReport();
  return (
    <div>
      <h4 className="text-sm font-medium text-foreground">{t.checksTitle}</h4>
      <ul className="mt-2 divide-y divide-border/70 border-y border-border/70">
        {checks.map((check) => {
          const state = report?.checks.find((c) => c.id === check.id)?.state;
          const tone = state ? CHECK_TONE[state] : "idle";
          return (
            <li key={check.id} className="py-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium text-foreground">{check.label}</span>
                <span className={cn("inline-flex shrink-0 items-center gap-2 text-sm", tone === "signal" ? "text-foreground" : "text-muted-foreground")}>
                  <LiveDot tone={tone} pulse={false} />
                  {state ? t.states[state] : t.states.pending}
                </span>
              </div>
              <p className="mt-0.5 text-pretty text-sm text-muted-foreground">{check.meaning}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
