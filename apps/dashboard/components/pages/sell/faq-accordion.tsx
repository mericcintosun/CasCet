"use client";

import * as React from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useHashTarget } from "./use-hash-target";

export interface FaqAccordionItem {
  /** The item's anchor ("faq-pay-with"): /sell#faq-pay-with opens it. */
  anchor: string;
  q: string;
  /** The answer: one or two plain sentences. */
  a: string;
}

/**
 * The questions, one open at a time. Every answer is in the server HTML (forceMount; a closed answer is hidden),
 * and an address that points at an answer opens it and brings it into view.
 */
export function FaqAccordion({ items }: { items: readonly FaqAccordionItem[] }) {
  const [open, setOpen] = React.useState("");
  const anchors = React.useMemo(() => items.map((item) => item.anchor), [items]);

  useHashTarget(anchors, (anchor) => {
    setOpen(anchor);
    requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block: "start" }));
  });

  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="border-t border-border">
      {items.map((item) => (
        // forceMount keeps every answer in the server HTML; Radix then leaves a closed answer's region in the page,
        // so a closed item hides the whole region (no empty landmark for screen readers).
        <AccordionItem
          key={item.anchor}
          value={item.anchor}
          id={item.anchor}
          className="scroll-mt-24 [&>[role=region][data-state=closed]]:hidden"
        >
          <AccordionTrigger className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background gap-6 text-pretty py-6 text-[17px] font-medium tracking-[-0.01em] hover:text-foreground [&>svg]:transition-transform [&>svg]:duration-base [&[data-state=open]>svg]:text-primary">
            {item.q}
          </AccordionTrigger>
          <AccordionContent forceMount className="max-w-[62ch] pb-6 text-[15px]">
            {item.a}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
