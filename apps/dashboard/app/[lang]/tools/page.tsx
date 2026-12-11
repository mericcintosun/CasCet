import type { Metadata } from "next";
import { LiveReportProvider } from "@/components/pages/tools/live-report";
import { MainnetSection } from "@/components/pages/tools/mainnet-section";
import { TestnetSection } from "@/components/pages/tools/testnet-section";
import { ToolsHeader } from "@/components/pages/tools/tools-header";
import { getGatewayPrices } from "@/lib/gateways/prices";
import { GATEWAYS } from "@/lib/gateways/registry";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { STATUS_TTL_MS } from "@/lib/status/check";
import { CHECK_IDS } from "@/lib/status/report";
import { toolsPageView } from "@/lib/tools/view";

/**
 * /tools and /tr/tools: what an agent can pay for right now, in plain words. The title block with the live
 * status beside it, #testnet with one card per gateway (the public test gateway keeps id="public-test-gateway",
 * the /status 308 target; its developer details sit behind one disclosure), and #mainnet as one roadmap row.
 * Prices are read on the server and cached for two minutes (lib/gateways/prices.ts); the live checks are read in
 * the browser from /api/status by one shared poller, so the page stays static in between.
 */
export const dynamicParams = false;
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).tools.meta;
  return pageMetadata({ lang, path: "/tools", title: t.title, description: t.description });
}

export default async function ToolsPage({ params }: PageParams) {
  const lang = await readLang(params);
  const d = getDictionary(lang);
  const t = d.tools;
  const prices = new Map(await Promise.all(GATEWAYS.map(async (gateway) => [gateway.id, await getGatewayPrices(gateway)] as const)));
  const view = toolsPageView(t, lang, (id) => prices.get(id) ?? null);

  return (
    <LiveReportProvider ids={CHECK_IDS} ttlMs={STATUS_TTL_MS} enabled={view.live !== null}>
      <ToolsHeader t={t} liveName={view.live?.name ?? null} />
      <TestnetSection gateways={view.testnet} checks={view.checks} lang={lang} t={t} common={d.common} />
      <MainnetSection gateways={view.mainnet} checks={view.checks} lang={lang} t={t} common={d.common} />
    </LiveReportProvider>
  );
}
