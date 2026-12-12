import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SmartLink } from "@/components/shared/links";
import { Reveal } from "@/components/motion/reveal";
import { Spotlight } from "@/components/motion/spotlight";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { HOME_IDS, type HomeView } from "@/lib/home/view";
import { localizedHref } from "@/lib/i18n/paths";
import { PARTNER_CONTACT } from "@/lib/site/constants";
import { HomeSection } from "./home-section";
import { SeatMap } from "./seat-map";

/**
 * #for-sellers on 12 columns: left, the pitch (heading, one lead, the way into /sell) over three plain facts on
 * hairlines; right, the design-partner offer on the dark stage, the three open seats drawn as the CasCet mark.
 */
export function Sellers({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.sellers;
  return (
    <HomeSection id={HOME_IDS.sellers} labelledBy="sellers-title" rule>
      <div className="site-grid gap-y-12">
        <Reveal className="col-span-4 md:col-span-6 lg:col-span-6">
          <SectionHeading id="sellers-title" title={t.title} lead={t.lead} />
          <Link
            href={localizedHref(lang, "/sell")}
            className="group mt-6 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t.howSelling}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
          </Link>
          <dl className="mt-10 divide-y divide-border border-y border-border">
            {t.points.map((point) => (
              <div key={point.title} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-6">
                <dt className="font-medium text-foreground">{point.title}</dt>
                <dd className="text-pretty text-muted-foreground">{point.body}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Reveal delay={0.08} className="col-span-4 md:col-span-6 lg:col-span-5 lg:col-start-8">
          <Spotlight className="dark stage flex h-full flex-col rounded-2xl border border-stage-border p-6 sm:p-8">
            <SeatMap className="h-24 w-28 sm:h-28 sm:w-32" />
            <h3 className="mt-8 text-balance text-heading text-stage-foreground">{t.partners.title}</h3>
            <p className="mt-2 max-w-[40ch] text-pretty text-stage-muted">{t.partners.body}</p>
            <div className="mt-8 flex flex-1 flex-col justify-end">
              <div>
                <Button asChild className="group active:scale-[0.98]">
                  <SmartLink href={PARTNER_CONTACT.href} icon={false}>
                    {t.partners.cta}
                    <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
                  </SmartLink>
                </Button>
              </div>
              <p className="mt-3 text-sm text-stage-muted">{t.partners.replyTime}</p>
            </div>
          </Spotlight>
        </Reveal>
      </div>
    </HomeSection>
  );
}
