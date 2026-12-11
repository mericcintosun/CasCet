import { FaqAccordion } from "@/components/landing/faq-accordion";
import { SectionHeading } from "@/components/landing/section-heading";
import { FAQ_ITEMS } from "@/lib/home-content";

/** Section 6: six questions a buyer asks before letting an agent pay (copy in lib/home-content.ts). */
export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading id="faq-title" eyebrow="FAQ" title="Before your agent pays" />
        <FaqAccordion items={FAQ_ITEMS} className="mt-8" />
      </div>
    </section>
  );
}
