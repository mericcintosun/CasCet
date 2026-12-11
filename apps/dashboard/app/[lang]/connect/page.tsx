import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { BeforeYouStart } from "@/components/pages/connect/before-you-start";
import { ConnectBuilder } from "@/components/pages/connect/connect-builder";
import { FinePrint } from "@/components/site/section";
import { gatewayQuote, type GatewayQuote } from "@/lib/connect-config";
import { tokenSuggestions } from "@/lib/connect-tokens";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { CONNECT_PRESETS, getGateway } from "@/lib/gateways";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";

/** /connect and /tr/connect: the buyer's spending limits, in the old app-page look (copy deck §3). */
export const dynamicParams = false;
// The live prices behind "≈ $" and the per-call hint: rebuilt as often as lib/gateway-prices.ts reads them.
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).connect.meta;
  return pageMetadata({ lang, path: "/connect", title: t.title, description: t.description });
}

/** The live prices of every preset's gateway, condensed for the builder. A gateway that cannot be read is left out. */
async function presetQuotes(): Promise<GatewayQuote[]> {
  const ids = [...new Set(Object.values(CONNECT_PRESETS).map((p) => p.gatewayId))];
  const quotes = await Promise.all(
    ids.map(async (id) => {
      const gateway = getGateway(id);
      return gateway ? gatewayQuote(gateway, await getGatewayPrices(gateway)) : null;
    }),
  );
  return quotes.filter((q): q is GatewayQuote => q !== null);
}

export default async function ConnectPage({ params }: PageParams) {
  const d = getDictionary(await readLang(params));
  const t = d.connect;
  const quotes = await presetQuotes();
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="aurora absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-16 sm:pt-20">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{t.header.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{t.heading}</h1>
          <p className="mt-4 max-w-2xl text-pretty leading-relaxed text-muted-foreground">{t.header.lead}</p>
          <FinePrint icon={ShieldCheck} className="mt-6">
            {t.header.privacy}
          </FinePrint>
        </div>
      </section>

      <BeforeYouStart t={t.before} facts={d.common.facts} />

      <section id="setup" aria-labelledby="setup-title" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16 sm:py-24">
        {/* useSearchParams: the form is rendered in the browser, from the link's ?preset= and other parameters. */}
        <Suspense
          fallback={
            <p role="status" className="min-h-[40rem] text-sm text-muted-foreground">
              {t.header.loading}
            </p>
          }
        >
          <ConnectBuilder t={t} quotes={quotes} suggestions={tokenSuggestions()} />
        </Suspense>
      </section>
    </>
  );
}
