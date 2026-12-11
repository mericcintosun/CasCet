import * as React from "react";
import { Section } from "@/components/site/section";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export interface FaqItem {
  q: string;
  a: React.ReactNode;
}

/** The old FAQ: a centered section with the accordion. Also the pattern for any "technical details" fold. */
export function Faq({ id, eyebrow, title, items }: { id?: string; eyebrow: string; title: React.ReactNode; items: readonly FaqItem[] }) {
  return (
    <Section id={id} eyebrow={eyebrow} title={title} centered>
      <Details items={items} />
    </Section>
  );
}

/** The accordion alone, for a collapsed "technical details" part inside any section. */
export function Details({ items, className }: { items: readonly FaqItem[]; className?: string }) {
  return (
    <Accordion type="single" collapsible className={className ? `text-left ${className}` : "text-left"}>
      {items.map((item, i) => (
        <AccordionItem key={i} value={`item-${i}`}>
          <AccordionTrigger>{item.q}</AccordionTrigger>
          <AccordionContent>{item.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
