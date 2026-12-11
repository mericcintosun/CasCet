import type { Metadata } from "next";
import { CheckYourself } from "@/components/pages/tools/check-yourself";
import { HealthStrip } from "@/components/pages/tools/health-strip";
import { LiveReportProvider } from "@/components/pages/tools/live-report";
import { MainnetSection } from "@/components/pages/tools/mainnet-section";
import { TestnetSection } from "@/components/pages/tools/testnet-section";
import { ToolsHeader } from "@/components/pages/tools/tools-header";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { GATEWAYS } from "@/lib/gateways";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { CHECK_IDS, STATUS_TTL_MS } from "@/lib/status";
import { CHECK_YOURSELF_ANCHOR, LIVE_CHECKS_ANCHOR } from "@/lib/tools-page";
import { toolsPageView } from "@/lib/tools-view";

/**
 * /tools and /tr/tools: what an agent can pay for right now. The title block with the live status beside it,
 * #testnet with one instrument per gateway (the public test gateway keeps id="public-test-gateway", the /status
 * 308 target), the five live checks, the same requests to run yourself, and #mainnet as one roadmap row.
 * Prices are read on the server and cached for two minutes (lib/gateway-prices.ts); the live checks are read in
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
      <ToolsHeader t={t} liveName={view.live?.name ?? null} checkCount={CHECK_IDS.length} checksHref={`#${LIVE_CHECKS_ANCHOR}`} />
      <TestnetSection gateways={view.testnet} lang={lang} t={t} common={d.common} />
      {view.live !== null && (
        <>
          <HealthStrip id={LIVE_CHECKS_ANCHOR} rows={view.checks} notes={view.checksNotes} jsonHref="/api/status" t={t.checks} />
          <CheckYourself id={CHECK_YOURSELF_ANCHOR} commands={view.live.commands} lang={lang} t={t.checkYourself} />
        </>
      )}
      <MainnetSection gateways={view.mainnet} lang={lang} t={t} common={d.common} />
    </LiveReportProvider>
  );
}
