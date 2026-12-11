"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { LiveRates } from "@/lib/sell-setup";

// The form is large and only some visitors open it: its code loads when the item opens.
const BuildWizard = dynamic(() => import("@/components/build-wizard").then((m) => m.BuildWizard), {
  ssr: false,
  loading: () => (
    <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      Loading the setup form…
    </p>
  ),
});

const ITEM = "setup";

export interface DoItYourselfProps {
  /** The id of the section around it (DIY_ID of lib/sell-content.ts), passed in so the page copy stays out of this bundle. */
  anchorId: string;
  /** The label of the accordion item. */
  trigger: string;
  /** The public test gateway's live rates, for the form's tokens per dollar. */
  rates: LiveRates | null;
}

/**
 * The do-it-yourself setup of /sell: a closed accordion item that holds the
 * form. It opens when the page is opened at its anchor (#do-it-yourself, where
 * /build redirects) and when any link to that anchor is clicked, also when the
 * anchor is already in the URL, which fires no hashchange.
 */
export function DoItYourself({ anchorId, trigger, rates }: DoItYourselfProps) {
  const [open, setOpen] = React.useState("");

  React.useEffect(() => {
    const openOnHash = () => {
      if (window.location.hash === `#${anchorId}`) setOpen(ITEM);
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(`a[href="#${anchorId}"]`)) setOpen(ITEM);
    };
    openOnHash();
    window.addEventListener("hashchange", openOnHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", openOnHash);
      document.removeEventListener("click", onClick);
    };
  }, [anchorId]);

  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="rounded-lg border border-border bg-card px-4 sm:px-6">
      <AccordionItem value={ITEM} className="border-b-0">
        <AccordionTrigger>{trigger}</AccordionTrigger>
        {/* overflow: clip instead of hidden, so the form's output column can stay in view (sticky) on wide screens. */}
        <AccordionContent className="pr-0 text-foreground" style={{ overflow: "clip" }}>
          <BuildWizard rates={rates} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
