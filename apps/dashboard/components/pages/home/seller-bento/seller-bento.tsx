import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { Reveal } from "@/components/motion/reveal";
import { renderTerm } from "@/components/shared/render-term";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOME_IDS, type HomeView } from "@/lib/home-view";
import { localizedHref } from "@/lib/i18n/paths";
import { staggerDelay } from "@/lib/motion/tokens";
import { HomeSection } from "../home-section";
import { GatewayCell } from "./gateway-cell";
import { PartnersCell } from "./partners-cell";
import { PriceCell } from "./price-cell";
import { SettleCell } from "./settle-cell";

/**
 * #for-sellers: the heading with the way into /sell, then a bento of four instruments on 12 columns, wide and narrow
 * in turn (7·5 over 5·7): the gateway in front of an MCP server, a price stepper, the settle times and the three
 * design-partner seats. Two columns from md (the wide cells span both), one on a phone.
 */
export function SellerBento({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.sellers;
  const cells = [
    { key: "gateway", span: "md:col-span-2 lg:col-span-7", cell: <GatewayCell t={t.wrap} className="h-full" /> },
    { key: "price", span: "lg:col-span-5", cell: <PriceCell t={t.price} lang={lang} className="h-full" /> },
    { key: "settle", span: "lg:col-span-5", cell: <SettleCell t={t.paid} lang={lang} className="h-full" /> },
    { key: "partners", span: "md:col-span-2 lg:col-span-7", cell: <PartnersCell t={t.partners} className="h-full" /> },
  ];

  return (
    <HomeSection id={HOME_IDS.sellers} labelledBy="sellers-title" rule>
      <Reveal>
        <SectionHeading id="sellers-title" title={t.title} lead={rich(t.lead, { term: renderTerm })}>
          <Link
            href={localizedHref(lang, "/sell")}
            className="group inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t.howSelling}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
          </Link>
        </SectionHeading>
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:mt-16 lg:grid-cols-12">
        {cells.map(({ key, span, cell }, i) => (
          <Reveal key={key} delay={staggerDelay(i)} className={`min-w-0 ${span}`}>
            {cell}
          </Reveal>
        ))}
      </div>
    </HomeSection>
  );
}
