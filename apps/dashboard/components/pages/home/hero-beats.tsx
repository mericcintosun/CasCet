import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/shared/links";
import { LogoMark } from "@/components/site/logo";
import { Beam, BeamTrack } from "@/components/motion/beam";
import { HOW_IT_WORKS_ID } from "@/lib/site/nav";
import { Button } from "@/components/ui/button";
import type { HomeView } from "@/lib/home/view";
import type { Lang } from "@/lib/i18n/config";
import { localizedHref } from "@/lib/i18n/paths";
import { BUILDATHON, COHORT, SET_LIMITS_HREF } from "@/lib/site/constants";
import { cn } from "@/lib/utils";

/** The vertical line of the skip cue: a payment pulse runs down it, toward the page below. */
const CUE_PATH = "M1 0 V44";

/** A dark halo behind small text that sits over the bright filaments of the video, so it keeps its contrast there. */
const HALO = "[text-shadow:0_0_2px_hsl(228_16%_4%/0.9),0_1px_10px_hsl(228_16%_4%/0.9)]";

const CREDENTIAL_LINK =
  "rounded-sm underline decoration-stage-border underline-offset-4 transition-colors duration-micro hover:text-stage-foreground hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-stage";

/**
 * Beat 1 of the intro, the first screen: the page's h1 (the one gradient phrase of the site), one sentence, the two
 * buttons, the credentials and, at the foot of the stage, a link past the scroll-scrubbed intro. Everything is in
 * the server HTML and nothing fades in: the first screen never waits for script. The h1 is wider than the caption
 * column so the English headline sets in two lines at display size. On a phone held sideways (a window under 480px
 * high) the h1 steps down a size and the gaps tighten, so the whole block still fits the stage.
 */
export function HeroBeat({ lang, hero }: { lang: Lang; hero: HomeView["hero"] }) {
  return (
    <>
      <div className="relative flex flex-col items-center">
        {/* a soft stage-colored scrim behind the type, over the brightest filaments of the video */}
        <div aria-hidden className="absolute -inset-x-24 -inset-y-24 -z-10 bg-[radial-gradient(closest-side,hsl(var(--stage)/0.72),transparent)]" />
        <h1 className="w-[min(calc(100vw-3rem),68rem)] text-balance text-display [@media(max-height:480px)]:text-title">
          {rich(hero.title, { em: (s) => <span className="text-gradient">{s}</span> })}
        </h1>
        <p className="mt-6 max-w-[36rem] text-pretty text-lead text-stage-muted [@media(max-height:480px)]:mt-3">{hero.lead}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3 [@media(max-height:480px)]:mt-5">
          <Button asChild size="lg" className="group active:scale-[0.98]">
            <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
              {hero.setLimits}
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="border-stage-border bg-stage/40 backdrop-blur-sm active:scale-[0.98]">
            <Link href={localizedHref(lang, "/sell")}>{hero.sell}</Link>
          </Button>
        </div>
        {(COHORT || BUILDATHON) && (
          <p
            className={cn(
              "mt-7 flex flex-col items-center gap-y-2 font-mono [@media(max-height:480px)]:mt-4 text-[11px] text-stage-foreground/80 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-2.5",
              HALO,
            )}
          >
            <span className="sr-only">{hero.credentialsSr} </span>
            {COHORT && (
              <ExternalLink href={COHORT.href} icon={false} className={CREDENTIAL_LINK}>
                {hero.cohort}
              </ExternalLink>
            )}
            {COHORT && BUILDATHON && (
              <span aria-hidden className="hidden sm:inline">
                ·
              </span>
            )}
            {BUILDATHON && (
              <ExternalLink href={BUILDATHON.href} icon={false} className={CREDENTIAL_LINK}>
                {hero.buildathon}
              </ExternalLink>
            )}
          </p>
        )}
      </div>
      {/* Outside the centered block, so it sits at the foot of the stage, high enough to clear the header's height
          (the stage starts under the header until it sticks). Only where the stage has room under the credentials:
          not on phones or short windows. Hidden with reduced motion: the intro is then a short static block with
          nothing to skip. */}
      <a
        href={`#${HOW_IT_WORKS_ID}`}
        className={cn(
          "group absolute bottom-20 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 rounded-md px-2 py-1 text-xs text-stage-foreground/80 transition-colors duration-micro hover:text-stage-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-stage sm:[@media(min-height:800px)]:flex motion-reduce:!hidden",
          HALO,
        )}
      >
        {hero.skip}
        <svg aria-hidden viewBox="0 0 2 44" className="h-11 w-0.5 overflow-visible">
          <BeamTrack d={CUE_PATH} className="text-stage-border" />
          <Beam d={CUE_PATH} duration={1.8} repeatDelay={0.4} segment={0.3} strokeWidth={2} />
        </svg>
      </a>
    </>
  );
}

/** Beat 2: the question. Two tones on the stage: the sentence muted, its point bright (no gradient). */
export function QuestionBeat({ text }: { text: string }) {
  return (
    <p className="mx-auto max-w-3xl text-balance text-display-sm text-stage-muted">
      {rich(text, { em: (s) => <span className="text-stage-foreground">{s}</span> })}
    </p>
  );
}

/** Beat 3: the lockup. The new mark in lime, the wordmark at display size, the tagline in sentence case. */
export function LockupBeat({ kicker }: { kicker: string }) {
  return (
    <div className="flex flex-col items-center">
      <LogoMark className="h-16 w-16 text-primary [filter:drop-shadow(0_0_18px_hsl(var(--primary)/0.45))] sm:h-20 sm:w-20" />
      <span className="mt-6 text-display">CasCet</span>
      <span className={cn("mt-3 text-lead text-stage-foreground/80", HALO)}>{kicker}</span>
    </div>
  );
}
