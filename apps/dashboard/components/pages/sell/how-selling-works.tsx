import * as React from "react";
import { rich } from "@/components/i18n/rich";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { SectionHeading } from "@/components/shared/section-heading";
import type { SellPageView } from "@/lib/sell-page";
import { SellWalkthrough } from "./walkthrough";

export interface HowSellingWorksProps {
  id: string;
  steps: SellPageView["steps"];
  lang: SellPageView["lang"];
}

/** #how-selling-works: the two-tone heading and the step walkthrough (Wrap, Price, Get paid). */
export function HowSellingWorks({ id, steps, lang }: HowSellingWorksProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20">
      <div className="site-container section-y">
        <SectionHeading id={titleId} title={steps.t.title} lead={rich(steps.t.lead, { term: renderTerm })} />
        <Reveal className="mt-12 lg:mt-16">
          <SellWalkthrough t={steps.t} wrap={steps.wrap} price={steps.price} paid={steps.paid} lang={lang} />
        </Reveal>
      </div>
    </section>
  );
}
