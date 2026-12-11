import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { SmartLink } from "@/components/links";
import { Button } from "@/components/ui/button";
import type { HomeView } from "@/lib/home-view";
import { PARTNER_CONTACT } from "@/lib/site";
import { BentoCell } from "./bento-cell";
import { SeatMap } from "./seat-map";

const BODY_LINK = "text-foreground underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary";

/**
 * "Three design partners": the offer, the three open seats as a map of the CasCet mark, the contact button (its
 * channel is an owner decision: PARTNER_CONTACT), the reply time and the one approved fee line. No dates.
 */
export function PartnersCell({ t, className }: { t: HomeView["sellers"]["partners"]; className?: string }) {
  return (
    <BentoCell
      title={t.title}
      body={rich(t.body, {
        link: (s) => (
          <SmartLink href="/tools" className={BODY_LINK}>
            {s}
          </SmartLink>
        ),
      })}
      className={className}
    >
      <div className="grid items-end gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="order-2 sm:order-1">
          <Button asChild className="group active:scale-[0.98]">
            <SmartLink href={PARTNER_CONTACT.href} icon={false}>
              {t.cta}
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
            </SmartLink>
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">{t.replyTime}</p>
          <p className="mt-4 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">{t.fee}</p>
        </div>
        <SeatMap className="order-1 h-28 w-32 justify-self-center sm:order-2 sm:h-36 sm:w-40 sm:justify-self-end" />
      </div>
    </BentoCell>
  );
}
