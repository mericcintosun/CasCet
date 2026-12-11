import { rich } from "@/components/i18n/rich";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOW_IT_WORKS_ID } from "@/components/site-nav";
import { refusalOutput, type HomeView } from "@/lib/home-view";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { FlowDiagram } from "./flow";
import { HomeSection } from "./home-section";

/**
 * #how-it-works: the heading (two-tone title, a lead whose jargon opens in the glossary), then the payment flow
 * diagram, which carries the three steps as captions synced with its run (components/pages/home/flow).
 */
export function HowItWorks({ view, flow }: { view: HomeView; flow: FlowDictionary }) {
  const t = view.how;
  return (
    <HomeSection id={HOW_IT_WORKS_ID} labelledBy="how-title">
      <Reveal>
        <SectionHeading id="how-title" title={t.title} lead={rich(t.lead, { term: renderTerm })} />
      </Reveal>
      <FlowDiagram t={flow} steps={t.steps} refusal={refusalOutput()} className="mt-12 lg:mt-16" />
    </HomeSection>
  );
}
