import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/links";
import { LogoMark } from "@/components/logo";
import { StatusTag } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import type { HomeView } from "@/lib/home-view";
import { PUBLIC_TEST_GATEWAY_HREF } from "@/lib/home-view";
import { localizedHref } from "@/lib/i18n/paths";
import { BUILDATHON, COHORT, SET_LIMITS_HREF } from "@/lib/site";
import { ScrollVideo } from "./scroll-video";

const BEAT = "text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl";
const gradient = (s: string) => <span className="text-gradient">{s}</span>;

/**
 * The homepage opener: the old cinematic scroll video, shortened to 300vh. Beat 1 is the hero (status tag,
 * the page's h1, one sentence, the two buttons, the credentials), so the first screen says what CasCet is
 * and what to do next. Beat 2 is the old question, beat 3 the lockup without its small sub-line.
 */
export function HomeIntro({ view }: { view: HomeView }) {
  const { lang, hero, intro } = view;
  return (
    <ScrollVideo
      src="/cinematic-cascet.mp4"
      poster="/hero.png"
      heightVh={300}
      // Crop ~16% off the bottom (anchored to the top): hides the generator's mark in the clip's lower edge.
      videoClassName="absolute left-0 top-0 h-[120%] w-full object-cover object-top"
      captions={[
        <div key="hero" className="relative flex flex-col items-center">
          {/* a soft stage-colored scrim behind the hero's small text, over the bright branches of the poster */}
          <div
            aria-hidden
            className="absolute -inset-x-8 -inset-y-16 -z-10 bg-[radial-gradient(closest-side,hsl(228_16%_5%/0.7),transparent)]"
          />
          <Link
            href={localizedHref(lang, PUBLIC_TEST_GATEWAY_HREF)}
            className="mb-6 rounded-md transition-opacity hover:opacity-80"
          >
            <span className="sr-only">{hero.statusSr} </span>
            <StatusTag>{hero.status}</StatusTag>
          </Link>
          <h1 className={BEAT}>{rich(hero.title, { em: gradient })}</h1>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-foreground/85 sm:text-lg">{hero.lead}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="gap-2">
              <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
                {hero.setLimits}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="gap-2">
              <Link href={localizedHref(lang, "/sell")}>
                <Store aria-hidden className="h-4 w-4" />
                {hero.sell}
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{hero.note}</p>
          {(COHORT || BUILDATHON) && (
            <p className="mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground">
              <span className="sr-only">{hero.credentialsSr} </span>
              {COHORT && (
                <ExternalLink href={COHORT.href} icon={false} className="underline decoration-border underline-offset-4 hover:text-foreground">
                  {hero.cohort}
                </ExternalLink>
              )}
              {COHORT && BUILDATHON && <span aria-hidden>·</span>}
              {BUILDATHON && (
                <ExternalLink href={BUILDATHON.href} icon={false} className="underline decoration-border underline-offset-4 hover:text-foreground">
                  {hero.buildathon}
                </ExternalLink>
              )}
            </p>
          )}
        </div>,
        <p key="beat2" className={BEAT}>
          {rich(intro.beat2, { em: gradient })}
        </p>,
        <div key="beat3" className="flex flex-col items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 p-3 text-primary ring-1 ring-primary/25">
            <LogoMark />
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">{intro.beat3Kicker}</span>
          <span className="text-6xl font-semibold tracking-tight lg:text-8xl">CasCet</span>
        </div>,
      ]}
    />
  );
}
