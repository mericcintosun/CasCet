import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { GatewayCard } from "@/components/pages/tools/gateway-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { GATEWAYS, gatewaysOn } from "@/lib/gateways";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localizedHref } from "@/lib/i18n/paths";
import { networkHeadingText } from "@/lib/tools-view";

/**
 * /tools and /tr/tools: what an agent can pay for right now, in the old look. A title block, then per network a
 * mono eyebrow heading: testnet lists each registry gateway in the glowing card (the public test gateway keeps
 * id="public-test-gateway", the /status 308 target), mainnet shows the planned line in a plain card.
 * Prices are read on the server and cached for two minutes (lib/gateway-prices.ts); the live state is read in the
 * browser from /api/status, so the page stays static in between.
 */
export const dynamicParams = false;
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).tools.meta;
  return pageMetadata({ lang, path: "/tools", title: t.title, description: t.description });
}

const EYEBROW_HEADING = "font-mono text-xs uppercase tracking-[0.2em] text-primary";

export default async function ToolsPage({ params }: PageParams) {
  const lang = await readLang(params);
  const d = getDictionary(lang);
  const t = d.tools;
  const prices = new Map(await Promise.all(GATEWAYS.map(async (gateway) => [gateway.id, await getGatewayPrices(gateway)] as const)));
  const testnet = gatewaysOn("casper:casper-test");
  const mainnet = gatewaysOn("casper:casper");

  return (
    <>
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-16 sm:pt-20">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{t.header.eyebrow}</p>
            <Badge variant="warning" className="gap-1">
              <FlaskConical aria-hidden className="h-3 w-3" /> {t.networks.testnet}
            </Badge>
          </div>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{t.header.title}</h1>
          <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">{t.header.lead}</p>
        </div>
      </section>

      <section id="testnet" aria-labelledby="testnet-heading" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-6 pb-16">
          <h2 id="testnet-heading" className={EYEBROW_HEADING}>
            {networkHeadingText("casper:casper-test", t)}
          </h2>
          <div className="mt-6 space-y-10">
            {testnet.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.testnet.empty}</p>
            ) : (
              testnet.map((gateway) => (
                <GatewayCard key={gateway.id} gateway={gateway} prices={prices.get(gateway.id) ?? null} lang={lang} t={t} common={d.common} />
              ))
            )}
          </div>
        </div>
      </section>

      <section id="mainnet" aria-labelledby="mainnet-heading" className="scroll-mt-20 border-t border-border bg-card/30">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <Reveal>
            <h2 id="mainnet-heading" className={EYEBROW_HEADING}>
              {networkHeadingText("casper:casper", t)}
            </h2>
          </Reveal>
          <div className="mt-6 space-y-10">
            {mainnet.length === 0 ? (
              <Reveal delay={60}>
                <Card>
                  <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">{t.mainnet.body}</p>
                    <Link
                      href={localizedHref(lang, "/sell")}
                      className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary transition-opacity hover:opacity-80"
                    >
                      {t.mainnet.sellHere}
                      <ArrowRight aria-hidden className="h-4 w-4" />
                    </Link>
                  </CardContent>
                </Card>
              </Reveal>
            ) : (
              mainnet.map((gateway) => (
                <GatewayCard key={gateway.id} gateway={gateway} prices={prices.get(gateway.id) ?? null} lang={lang} t={t} common={d.common} />
              ))
            )}
          </div>
        </div>
      </section>
    </>
  );
}
