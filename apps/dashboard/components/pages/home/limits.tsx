import { MediaFrame } from "@/components/motion/media-frame";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOME_IDS, type HomeView } from "@/lib/home-view";
import type { PlaygroundDictionary } from "@/lib/i18n/en/playground";
import type { PlaygroundScenario } from "@/lib/playground/scenario";
import { HomeSection } from "./home-section";
import { LimitsPlayground } from "./playground";

/**
 * #limits: the heading beside the limits image (a strand through four rings, one amber: a blocked payment), then
 * the limits playground (components/pages/home/playground) across the full width.
 */
export function Limits({ view, playground, scenario }: { view: HomeView; playground: PlaygroundDictionary; scenario: PlaygroundScenario }) {
  const t = view.limits;
  return (
    <HomeSection id={HOME_IDS.limits} labelledBy="limits-title" rule>
      <div className="site-grid items-end gap-y-10">
        <Reveal className="col-span-4 md:col-span-6 lg:col-span-7">
          <SectionHeading id="limits-title" title={t.title} lead={t.lead} />
        </Reveal>
        <Reveal delay={0.08} className="col-span-4 hidden md:col-span-6 md:block lg:col-span-5">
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

      <LimitsPlayground t={playground} items={t.items} scenario={scenario} lang={view.lang} className="mt-10 lg:mt-14" />
    </HomeSection>
  );
}
