import * as React from "react";
import { SectionHeading } from "@/components/shared/section-heading";
import type { SellPageView } from "@/lib/sell-page";
import { FaqAccordion } from "./faq-accordion";

export interface SellFaqProps {
  id: string;
  faq: SellPageView["faq"];
}

/**
 * #faq: five short questions. The heading stays in view on the left, the answers fold open on the right (each with
 * its own anchor, so /sell#faq-pay-with opens one).
 */
export function SellFaq({ id, faq }: SellFaqProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <div className="site-grid gap-y-10">
          <div className="col-span-4 md:col-span-6 lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <SectionHeading id={titleId} title={faq.title} />
            </div>
          </div>
          <div className="col-span-4 md:col-span-6 lg:col-span-8">
            <FaqAccordion items={faq.items} />
          </div>
        </div>
      </div>
    </section>
  );
}
