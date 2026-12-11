import { rich } from "@/components/i18n/rich";
import { MediaFrame } from "@/components/motion/media-frame";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { SectionHeading } from "@/components/shared/section-heading";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { HOME_IDS, type HomeView } from "@/lib/home-view";
import type { PlaygroundDictionary } from "@/lib/i18n/en/playground";
import type { PlaygroundScenario } from "@/lib/playground/scenario";
import { HomeSection } from "./home-section";
import { LimitsPlayground } from "./playground";

const lift = (s: string) => <strong className="font-medium text-foreground">{s}</strong>;

/**
 * #limits: the heading beside the limits image (a strand through four rings, one amber: a refused payment), the
 * limits playground (components/pages/home/playground) across the full width, and what the limits cannot do,
 * folded underneath.
 */
export function Limits({ view, playground, scenario }: { view: HomeView; playground: PlaygroundDictionary; scenario: PlaygroundScenario }) {
  const t = view.limits;
  return (
    <HomeSection id={HOME_IDS.limits} labelledBy="limits-title" rule>
      <div className="site-grid items-end gap-y-10">
        <Reveal className="col-span-4 md:col-span-6 lg:col-span-7">
          <SectionHeading id="limits-title" title={t.title} lead={rich(t.lead, { term: renderTerm, strong: lift })} />
        </Reveal>
        <Reveal delay={0.08} className="col-span-4 md:col-span-6 lg:col-span-5">
          <MediaFrame
            src="/media/sections/limits.webp"
            width={941}
            height={1672}
            sizes="(min-width: 1024px) 440px, 100vw"
            position="50% 56%"
            mask="fade-l"
            parallax={12}
            className="aspect-[16/9] lg:aspect-[4/3]"
          />
        </Reveal>
      </div>

      <LimitsPlayground t={playground} items={t.items} scenario={scenario} lang={view.lang} className="mt-12 lg:mt-16" />

      <Reveal className="mt-10">
        <Accordion type="single" collapsible className="border-t border-border">
          <AccordionItem value="details">
            <AccordionTrigger>{t.details.trigger}</AccordionTrigger>
            <AccordionContent className="pr-0">
              <ul className="grid gap-x-10 sm:grid-cols-2">
                {t.details.items.map((item, i) => (
                  <li key={i} className="border-t border-border/70 py-4 text-pretty leading-relaxed">
                    {rich(item, { strong: lift })}
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Reveal>
    </HomeSection>
  );
}
