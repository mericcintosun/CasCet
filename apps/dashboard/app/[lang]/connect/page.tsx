import type { Metadata } from "next";
import { ConnectHeader } from "@/components/pages/connect/connect-header";
import { Preflight } from "@/components/pages/connect/preflight";
import { SetupSection } from "@/components/pages/connect/setup-section";
import { gatewayQuote, type GatewayQuote } from "@/lib/connect/config";
import { tokenSuggestions } from "@/lib/connect/tokens";
import { getGatewayPrices } from "@/lib/gateways/prices";
import { CONNECT_PRESETS, getGateway } from "@/lib/gateways/registry";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { quoteToolsOf, type QuoteTools } from "@/lib/connect/limit-coverage";

/** /connect and /tr/connect: the buyer's spending limits as a short setup (where, how much, one box to copy). */
export const dynamicParams = false;
// The live prices behind "about $" and the line under the amounts: rebuilt as often as lib/gateways/prices.ts reads them.
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).connect.meta;
  return pageMetadata({ lang, path: "/connect", title: t.title, description: t.description });
}

/** The live prices of every preset's gateway, condensed for the setup, with their tool ids. A gateway that cannot be read is left out. */
async function presetPrices(): Promise<{ quotes: GatewayQuote[]; tools: QuoteTools[] }> {
  const ids = [...new Set(Object.values(CONNECT_PRESETS).map((p) => p.gatewayId))];
  const read = await Promise.all(
    ids.map(async (id) => {
      const gateway = getGateway(id);
      if (!gateway) return null;
      const prices = await getGatewayPrices(gateway);
      const quote = gatewayQuote(gateway, prices);
      const tools = quoteToolsOf(prices);
      return quote && tools ? { quote, tools } : null;
    }),
  );
  const found = read.filter((x) => x !== null);
  return { quotes: found.map((x) => x.quote), tools: found.map((x) => x.tools) };
}

export default async function ConnectPage({ params }: PageParams) {
  const d = getDictionary(await readLang(params));
  const t = d.connect;
  const { quotes, tools } = await presetPrices();
  return (
    <>
      <ConnectHeader t={t} />
      <Preflight t={t.preflight} copied={t.box.copied} facts={d.common.facts} />
      <SetupSection t={t} quotes={quotes} quoteTools={tools} suggestions={tokenSuggestions()} />
    </>
  );
}
