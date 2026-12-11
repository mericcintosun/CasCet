import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { localizedHref } from "@/lib/i18n/paths";
import { networkHeadingText, type CheckRowView, type GatewayView } from "@/lib/tools-view";
import { GatewayCard } from "./gateway-card";

export interface MainnetSectionProps {
  gateways: readonly GatewayView[];
  /** The live checks, shown in the setup details of the gateway /api/status checks. */
  checks: readonly CheckRowView[];
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}

/**
 * #mainnet. With no mainnet gateway (today): one hairline roadmap row, the network chip with a small track
 * (testnet filled, mainnet hollow: not live yet), one sentence and the way to sell there. With gateways: their
 * cards, as on testnet.
 */
export function MainnetSection({ gateways, checks, lang, t, common }: MainnetSectionProps) {
  const heading = networkHeadingText("casper:casper", t);
  if (gateways.length > 0) {
    return (
      <section id="mainnet" aria-labelledby="mainnet-title" className="scroll-mt-20 border-t border-border">
        <div className="site-container section-y">
          <h2 id="mainnet-title" className="text-balance text-title">
            {heading}
          </h2>
          <div className="mt-10 space-y-10 sm:mt-14">
            {gateways.map((gateway) => (
              <GatewayCard key={gateway.id} view={gateway} checks={gateway.live ? checks : []} lang={lang} t={t} common={common} />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="mainnet" aria-labelledby="mainnet-title" className="scroll-mt-20 pb-20 sm:pb-24 lg:pb-28">
      <div className="site-container">
        <div className="site-grid items-center gap-y-5 border-y border-border py-8 sm:py-10">
          <div className="col-span-4 flex items-center gap-4 md:col-span-6 lg:col-span-4">
            <span aria-hidden className="flex shrink-0 items-center">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span className="mx-1.5 w-8 border-t border-dashed border-muted-foreground/60" />
              <span className="h-2.5 w-2.5 rounded-full border border-muted-foreground" />
            </span>
            <h2 id="mainnet-title" className="font-mono text-sm text-foreground">
              {heading}
            </h2>
          </div>
          <p className="col-span-4 text-pretty leading-relaxed text-muted-foreground md:col-span-4 lg:col-span-6">{t.mainnet.body}</p>
          <div className="col-span-4 md:col-span-2 md:justify-self-end lg:col-span-2">
            <Link
              href={localizedHref(lang, "/sell")}
              className="group inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-foreground transition-colors duration-micro hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {t.mainnet.sellHere}
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
