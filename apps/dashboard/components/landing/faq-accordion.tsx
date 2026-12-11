"use client";

import * as React from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export interface FaqAccordionItem {
  /** The item's anchor: a link to #<id> scrolls to it and opens it. */
  id: string;
  question: string;
  answer: string;
}

/**
 * The homepage FAQ, one answer open at a time. Each item carries its id, and
 * the item named by the URL hash opens, on load and on every hash change, so
 * the "Check it: FAQ" link of the status table lands on an open answer. The
 * server render has every item closed; the hash is read only after mount.
 */
export function FaqAccordion({ items, className }: { items: readonly FaqAccordionItem[]; className?: string }) {
  const [open, setOpen] = React.useState("");

  React.useEffect(() => {
    const ids = new Set(items.map((item) => item.id));
    const openFromHash = () => {
      // Item ids are plain ASCII, so the raw hash is compared as it is (no decoding that could throw).
      const id = window.location.hash.slice(1);
      if (ids.has(id)) setOpen(id);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [items]);

  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className={cn("border-t border-border", className)}>
      {items.map((item) => (
        <AccordionItem key={item.id} id={item.id} value={item.id}>
          <AccordionTrigger>{item.question}</AccordionTrigger>
          {/* forceMount: every answer is in the server HTML, hidden until its item opens. */}
          <AccordionContent forceMount>{item.answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
