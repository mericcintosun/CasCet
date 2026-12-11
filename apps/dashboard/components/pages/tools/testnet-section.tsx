import { SectionHeading } from "@/components/shared/section-heading";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { networkHeadingText, type CheckRowView, type GatewayView } from "@/lib/tools-view";
import { GatewayCard } from "./gateway-card";

export interface TestnetSectionProps {
  gateways: readonly GatewayView[];
  /** The live checks, shown in the setup details of the gateway /api/status checks. */
  checks: readonly CheckRowView[];
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}

/** #testnet: the network as a two-tone heading, then one card per listed gateway (or why there is none). */
export function TestnetSection({ gateways, checks, lang, t, common }: TestnetSectionProps) {
  return (
    <section id="testnet" aria-labelledby="testnet-title" className="scroll-mt-20">
      <div className="site-container section-y">
        <SectionHeading id="testnet-title" title={networkHeadingText("casper:casper-test", t)} />
        <div className="mt-10 space-y-10 sm:mt-14">
          {gateways.length === 0 ? (
            <p className="text-muted-foreground">{t.testnet.empty}</p>
          ) : (
            gateways.map((gateway) => <GatewayCard key={gateway.id} view={gateway} checks={gateway.live ? checks : []} lang={lang} t={t} common={common} />)
          )}
        </div>
      </div>
    </section>
  );
}
