"use client";

import * as React from "react";
import { FileJson, Link2, Loader2, Terminal } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { LiveRates } from "@/lib/sell-setup";
import { useHashTarget } from "./use-hash-target";

// The form is large and only some visitors open it: its code loads when the panel opens.
const BuildWizard = React.lazy(() => import("./build-wizard").then((m) => ({ default: m.BuildWizard })));

const ITEM = "setup";

export interface DiyPanelProps {
  /** The id of the section around it (DIY_ID of lib/sell-content.ts): opening the page there opens the panel. */
  anchorId: string;
  /** sell.diy: the panel's label, its loading line and what the form gives. */
  t: Pick<SellDictionary["diy"], "trigger" | "loading" | "outputs">;
  /** The file the form writes (cascet.config.json). */
  file: string;
  /** The form's strings (sell.wizard) and the two token names it shows. */
  wizard: SellDictionary["wizard"];
  tokens: { selfHosted: string; hosted: string };
  /** The public test gateway's live rates, for the form's tokens per dollar. */
  rates: LiveRates | null;
}

/**
 * The do-it-yourself setup of /sell: one framed panel, closed at first, whose header names what the form gives
 * (the config file, the commands, a buyer link). It opens when the page is opened at its anchor (#do-it-yourself,
 * where /build redirects) and when a link to that anchor is clicked.
 */
export function DiyPanel({ anchorId, t, file, wizard, tokens, rates }: DiyPanelProps) {
  const [open, setOpen] = React.useState("");
  useHashTarget([anchorId], () => setOpen(ITEM));

  const outputs = [
    { icon: FileJson, text: file, mono: true },
    { icon: Terminal, text: t.outputs.commands, mono: false },
    { icon: Link2, text: t.outputs.buyerLink, mono: false },
  ];

  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen}>
      <AccordionItem
        value={ITEM}
        className="rounded-2xl border bg-card/40 transition-colors duration-short data-[state=closed]:hover:border-primary/40"
      >
        <AccordionTrigger className="gap-6 px-5 py-6 hover:text-foreground sm:px-7 [&>svg]:h-5 [&>svg]:w-5 [&>svg]:transition-transform [&>svg]:duration-base">
          <span className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <span className="text-heading text-foreground">{t.trigger}</span>
            <span className="sr-only">{t.outputs.label}</span>
            <span className="flex flex-wrap gap-2">
              {outputs.map(({ icon: Icon, text, mono }) => (
                <span
                  key={text}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background/60 px-2.5 text-xs font-normal text-muted-foreground"
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  {mono ? (
                    <code lang="en" className="font-mono">
                      {text}
                    </code>
                  ) : (
                    text
                  )}
                </span>
              ))}
            </span>
          </span>
        </AccordionTrigger>
        {/* overflow: clip instead of hidden, so the form's output column can stay in view (sticky) on wide screens. */}
        <AccordionContent className="px-5 pr-5 text-foreground sm:px-7 sm:pr-7" style={{ overflow: "clip" }}>
          <React.Suspense
            fallback={
              <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {t.loading}
              </p>
            }
          >
            <BuildWizard t={wizard} tokens={tokens} rates={rates} />
          </React.Suspense>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
