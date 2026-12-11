"use client";

import * as React from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useHashTarget } from "./use-hash-target";

export interface FaqAccordionItem {
  /** The item's anchor ("faq-pay-with"): /sell#faq-pay-with opens it. */
  anchor: string;
  q: string;
  /** The answer, already rendered (rich text with code and links). */
  a: React.ReactNode;
}

/**
 * The questions, one open at a time. Every answer is in the server HTML (forceMount; a closed answer hides itself),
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
        <AccordionItem key={item.anchor} value={item.anchor} id={item.anchor} className="scroll-mt-24">
          <AccordionTrigger className="gap-6 text-pretty py-6 text-[17px] font-medium tracking-[-0.01em] hover:text-foreground [&>svg]:transition-transform [&>svg]:duration-base [&[data-state=open]>svg]:text-primary">
            {item.q}
          </AccordionTrigger>
          {/* forceMount: every answer is in the server HTML. Radix then leaves a closed item visible, so the
              answer hides itself while its item is closed (the content element carries data-state). */}
          <AccordionContent forceMount className="max-w-[62ch] pb-6 text-[15px] [[data-state=closed]>&]:hidden">
            {item.a}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
