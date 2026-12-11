import { SectionHeading } from "@/components/shared/section-heading";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { networkHeadingText, type GatewayView } from "@/lib/tools-view";
import { GatewayInstrument } from "./gateway-instrument";

export interface TestnetSectionProps {
  gateways: readonly GatewayView[];
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}

/** #testnet: the network as a two-tone heading, then one instrument per listed gateway (or why there is none). */
export function TestnetSection({ gateways, lang, t, common }: TestnetSectionProps) {
  return (
    <section id="testnet" aria-labelledby="testnet-title" className="scroll-mt-20">
      <div className="site-container section-y">
        <SectionHeading id="testnet-title" title={networkHeadingText("casper:casper-test", t)} />
        <div className="mt-10 space-y-10 sm:mt-14">
          {gateways.length === 0 ? (
            <p className="text-muted-foreground">{t.testnet.empty}</p>
          ) : (
            gateways.map((gateway) => <GatewayInstrument key={gateway.id} view={gateway} lang={lang} t={t} common={common} />)
          )}
        </div>
      </div>
    </section>
  );
}
