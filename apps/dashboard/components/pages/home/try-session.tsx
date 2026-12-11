import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/links";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { HOME_IDS, type HomeView } from "@/lib/home-view";
import { localizedHref } from "@/lib/i18n/paths";
import { SET_LIMITS_HREF, TEST_TOKENS_URL } from "@/lib/site";
import { HomeSection } from "./home-section";
import { PricePanel } from "./price-panel";
import { TryPlayback } from "./try-playback";

/**
 * #try-it: what a first try on the public test gateway looks like. Left, the agent session plays in a terminal with
 * the three steps filling in under it; right, the live gateway it runs against (state, prices per call) and the two
 * ways to start. From lg the right column spans both rows, so the heading and the panel start on one line.
 */
export function TrySession({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.try;
  return (
    <HomeSection id={HOME_IDS.tryIt} labelledBy="try-title" className="border-y border-border bg-muted/25">
      <div className="site-grid gap-y-10 lg:gap-y-12">
        <Reveal className="col-span-4 md:col-span-6 lg:col-span-7">
          <SectionHeading id="try-title" title={t.title} lead={rich(t.lead, { term: renderTerm })} />
        </Reveal>

        <Reveal delay={0.06} className="col-span-4 min-w-0 md:col-span-6 lg:col-span-7">
          <TryPlayback title={t.session.title} lines={t.session.lines} progress={t.session.progress} steps={t.steps} stepsLabel={t.stepsLabel} />
        </Reveal>

        <Reveal delay={0.12} className="col-span-4 min-w-0 md:col-span-6 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1">
          <PricePanel card={t.card} lang={lang} />
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg" className="group active:scale-[0.98]">
              <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
                {t.openSetup}
                <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="active:scale-[0.98]">
              <ExternalLink href={TEST_TOKENS_URL} aria-describedby="try-test-tokens-note">
                {t.requestTokens}
              </ExternalLink>
            </Button>
          </div>
          <p id="try-test-tokens-note" className="mt-3 text-sm text-muted-foreground">
            {t.tokensNote}
          </p>
        </Reveal>
      </div>
    </HomeSection>
  );
}
