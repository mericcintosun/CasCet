"use client";

import * as React from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export interface FaqAccordionItem {
  /** The anchor of the item ("faq-pay-with"): a link to /#faq-pay-with opens that answer. */
  id: string;
  q: string;
  a: React.ReactNode;
}

/**
 * The questions, one open at a time, with an id on every item. When the address points at an item (on load or on
 * a later hash change), that item opens and scrolls into view, below the sticky header.
 */
export function FaqAccordion({ items, className }: { items: readonly FaqAccordionItem[]; className?: string }) {
  const [open, setOpen] = React.useState("");

  React.useEffect(() => {
    const ids = new Set(items.map((item) => item.id));
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!ids.has(id)) return;
      setOpen(id);
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className={className}>
      {items.map((item) => (
        <AccordionItem key={item.id} value={item.id} id={item.id} className="scroll-mt-24 first:border-t">
          <AccordionTrigger className="gap-6 py-6 text-lg tracking-tight">{item.q}</AccordionTrigger>
          <AccordionContent className="max-w-[62ch] pb-6 text-[15px]">{item.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
