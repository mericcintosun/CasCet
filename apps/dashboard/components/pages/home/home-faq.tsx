"use client";

import * as React from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export interface HomeFaqItem {
  /** The anchor of the item ("faq-pay-with"): a link to /#faq-pay-with opens that answer. */
  id: string;
  q: string;
  a: string;
}

/**
 * The old FAQ accordion with an id on every item. When the address points at an item (on load or on a
 * later hash change), that item opens and scrolls into view.
 */
export function HomeFaq({ items }: { items: readonly HomeFaqItem[] }) {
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
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="text-left">
      {items.map((item) => (
        <AccordionItem key={item.id} value={item.id} id={item.id} className="scroll-mt-24">
          <AccordionTrigger>{item.q}</AccordionTrigger>
          <AccordionContent>{item.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
