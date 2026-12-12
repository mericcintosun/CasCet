import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/shared/links";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOME_IDS, type HomeView } from "@/lib/home/view";
import { DOCS_URL } from "@/lib/site/constants";
import { FaqAccordion } from "./faq-accordion";
import { HomeSection } from "./home-section";

/**
 * #faq on 4/8 columns: left, the heading and the one link to the docs, sticky beside the answers from lg; right,
 * five short questions. A link to an item's id (/#faq-pay-with) opens that answer.
 */
export function FaqSection({ view }: { view: HomeView }) {
  const t = view.faq;
  return (
    <HomeSection id={HOME_IDS.faq} labelledBy="faq-title" rule>
      <div className="site-grid gap-y-10">
        <div className="col-span-4 md:col-span-6 lg:col-span-4">
          <Reveal className="lg:sticky lg:top-28">
            <SectionHeading id="faq-title" title={t.title} />
            <p className="mt-4 max-w-[32ch] text-pretty text-muted-foreground">
              {rich(t.more, {
                link: (s) => (
                  <ExternalLink
                    href={DOCS_URL}
                    className="rounded-sm text-foreground underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    {s}
                  </ExternalLink>
                ),
              })}
            </p>
          </Reveal>
        </div>
        <Reveal delay={0.06} className="col-span-4 md:col-span-6 lg:col-span-8">
          <FaqAccordion items={t.items} />
        </Reveal>
      </div>
    </HomeSection>
  );
}
