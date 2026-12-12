import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/shared/links";
import { MediaFrame } from "@/components/motion/media-frame";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { Button } from "@/components/ui/button";
import { HOME_IDS, type HomeView } from "@/lib/home/view";
import { localizedHref } from "@/lib/i18n/paths";
import { GITHUB_URL, SET_LIMITS_HREF, X_URL } from "@/lib/site/constants";

const LINK =
  "rounded-sm text-stage-foreground underline decoration-stage-border underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-stage";

/**
 * The closing band (#try-it): an inset, always-dark panel with the veins of band.webp on its right (a strip on top
 * on a phone), the closing line set left at display size (its second half quiet, no gradient), where to try it
 * (the test network, honestly: mainnet is not open yet), the two ways in and where to follow the build.
 */
export function ClosingBand({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.closing;
  return (
    <section id={HOME_IDS.tryIt} aria-labelledby="closing-title" className="scroll-mt-20 pb-20 sm:pb-24">
      <div className="site-container">
        <Reveal className="dark stage relative isolate overflow-hidden rounded-3xl border border-stage-border">
          <MediaFrame
            src="/media/sections/band.webp"
            width={2172}
            height={724}
            sizes="(min-width: 768px) 760px, 100vw"
            position="100% 50%"
            framed="never"
            parallax={16}
            className="h-36 w-full edge-fade-b sm:h-44 md:absolute md:inset-y-0 md:right-0 md:-z-10 md:h-auto md:w-[66%] md:edge-fade-l"
          />
          <div className="px-6 pb-10 pt-2 sm:px-10 sm:pb-12 md:max-w-[36rem] md:py-16 lg:max-w-[40rem] lg:px-14 lg:py-20">
            <h2 id="closing-title" className="text-balance text-display-sm">
              {rich(t.title, { em: (s) => <span className="text-stage-muted">{s}</span> })}
            </h2>
            <p className="mt-5 max-w-[44ch] text-pretty text-lead text-stage-muted">{rich(t.body, { term: renderTerm })}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg" className="group active:scale-[0.98]">
                <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
                  {t.setLimits}
                  <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-stage-border bg-stage/40 backdrop-blur-sm active:scale-[0.98]">
                <ExternalLink href={GITHUB_URL}>{t.readCode}</ExternalLink>
              </Button>
            </div>
            <p className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stage-border pt-6 text-sm text-stage-muted">
              <span>{t.follow}</span>
              <ExternalLink href={X_URL} className={LINK}>
                {t.xLabel}
              </ExternalLink>
              <ExternalLink href={GITHUB_URL} className={LINK}>
                {t.githubLabel}
              </ExternalLink>
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
