import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { SmartLink } from "@/components/shared/links";
import { LogoMark } from "@/components/site/logo";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import type { SellPageView } from "@/lib/sell/page";

const OFFER_ROWS = ["for", "get", "ask"] as const;

const LINK_CLASS =
  "rounded-sm text-foreground underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export interface PartnerSheetProps {
  id: string;
  apply: SellPageView["apply"];
  lang: SellPageView["lang"];
}

/**
 * #apply, the design partner offer as an editorial sheet: on the left the two-tone heading, the seats (no dates),
 * the contact button and its reply time; on the right the offer as definition rows, each lit by a lime bar on hover
 * or focus. The contact is PARTNER_CONTACT of lib/site/constants.ts, through SmartLink.
 */
export function PartnerSheet({ id, apply, lang }: PartnerSheetProps) {
  const { t } = apply;
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <div className="site-grid gap-y-14">
          <div className="col-span-4 md:col-span-6 lg:col-span-5">
            <SectionHeading id={titleId} title={t.title} lead={t.lead} />
            <Seats count={apply.seats} label={format(t.seats, { count: apply.seats })} />
            <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button asChild size="lg" className="gap-2">
                <SmartLink href={apply.contactHref} icon={false}>
                  {apply.becomePartner}
                  <ArrowUpRight aria-hidden className="h-4 w-4" />
                </SmartLink>
              </Button>
              <p className="text-sm text-muted-foreground">{apply.replyTime}</p>
            </div>
          </div>

          <Reveal className="col-span-4 md:col-span-6 lg:col-span-6 lg:col-start-7">
            <dl aria-label={t.offerLabel} className="border-t border-border">
              {OFFER_ROWS.map((key) => (
                <div
                  key={key}
                  className="group relative grid gap-1.5 border-b border-border py-6 pl-5 transition-colors duration-short hover:bg-muted/30 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-8"
                >
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 w-0.5 origin-top scale-y-0 bg-primary transition-transform duration-base ease-out-expo group-focus-within:scale-y-100 group-hover:scale-y-100 motion-reduce:transition-none"
                  />
                  <dt className="text-sm font-medium text-foreground">{t.offer[key].term}</dt>
                  <dd className="text-pretty text-[15px] leading-relaxed text-muted-foreground">
                    {rich(t.offer[key].detail, {
                      link: (s) => (
                        <Link href={localizedHref(lang, "/tools")} className={LINK_CLASS}>
                          {s}
                        </Link>
                      ),
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** The seats on offer: empty, dashed places that fill with lime as the pointer comes near. Decorative beside the label. */
function Seats({ count, label }: { count: number; label: string }) {
  return (
    <div className="group/seats mt-10 flex items-center gap-4">
      <div aria-hidden className="flex">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-primary/50 bg-background text-primary/70 transition-[transform,background-color,border-color,color] duration-base ease-out-expo [&:not(:first-child)]:-ml-2.5 group-hover/seats:-translate-y-0.5 group-hover/seats:border-solid group-hover/seats:bg-primary/10 group-hover/seats:text-primary motion-reduce:transition-none"
            style={{ transitionDelay: `${i * 60}ms` }}
          >
            <LogoMark className="h-4 w-4" />
          </span>
        ))}
      </div>
      <p className="font-mono text-label text-muted-foreground">{label}</p>
    </div>
  );
}
