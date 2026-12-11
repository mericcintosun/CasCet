import { Reveal } from "@/components/motion/reveal";
import { GlossaryTerm } from "@/components/shared/glossary-term";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOME_IDS, type HomeView } from "@/lib/home-view";
import { FaqAccordion } from "./faq-accordion";
import { HomeSection } from "./home-section";

/**
 * #faq on 4/8 columns: left, the heading and the "Words we use" chips (each opens its glossary entry), sticky
 * beside the answers from lg; right, the questions. A link to an item's id (/#faq-pay-with) opens that answer.
 */
export function FaqSection({ view }: { view: HomeView }) {
  const t = view.faq;
  return (
    <HomeSection id={HOME_IDS.faq} labelledBy="faq-title" rule>
      <div className="site-grid gap-y-10">
        <div className="col-span-4 md:col-span-6 lg:col-span-4">
          <Reveal className="lg:sticky lg:top-28">
            <SectionHeading id="faq-title" title={t.title} />
            <div className="mt-8">
              <p id="faq-glossary-title" className="font-mono text-label text-muted-foreground">
                {t.glossaryTitle}
              </p>
              <ul aria-labelledby="faq-glossary-title" className="mt-3 flex flex-wrap gap-2">
                {t.glossary.map((term) => (
                  <li key={term}>
                    <GlossaryTerm term={term} variant="chip" />
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
        <Reveal delay={0.06} className="col-span-4 md:col-span-6 lg:col-span-8">
          <FaqAccordion items={t.items} />
        </Reveal>
      </div>
    </HomeSection>
  );
}
