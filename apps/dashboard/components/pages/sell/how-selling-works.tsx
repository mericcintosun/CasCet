import * as React from "react";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import type { SellPageView } from "@/lib/sell-page";
import { SellWalkthrough } from "./walkthrough";

export interface HowSellingWorksProps {
  id: string;
  steps: SellPageView["steps"];
  lang: SellPageView["lang"];
}

/** #how-selling-works: the two-tone heading and the step walkthrough (Connect, Set prices, Get paid). */
export function HowSellingWorks({ id, steps, lang }: HowSellingWorksProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20">
      <div className="site-container section-y">
        <SectionHeading id={titleId} title={steps.t.title} lead={steps.t.lead} />
        <Reveal className="mt-12 lg:mt-16">
          <SellWalkthrough t={steps.t} prices={steps.prices} lang={lang} />
        </Reveal>
      </div>
    </section>
  );
}
