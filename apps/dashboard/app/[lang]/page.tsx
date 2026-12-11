import type { Metadata } from "next";
import { ClosingBand } from "@/components/pages/home/closing-band";
import { FaqSection } from "@/components/pages/home/faq";
import { HowItWorks } from "@/components/pages/home/how-it-works";
import { HomeIntro } from "@/components/pages/home/intro";
import { Limits } from "@/components/pages/home/limits";
import { SellerBento } from "@/components/pages/home/seller-bento";
import { TrySession } from "@/components/pages/home/try-session";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { homeView } from "@/lib/home-view";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { playgroundScenario } from "@/lib/playground/scenario";

/**
 * Home ("/" and "/tr"): the cinematic intro with beat 1 as the hero, then how it works (the flow diagram), the
 * limits playground, a first try on testnet, the seller bento, the FAQ and the closing band, all from
 * lib/home-view.ts in the page's language. Live data: the public test gateway's prices, read here on the server
 * (rebuilt every `revalidate` seconds, the same as PRICES_REVALIDATE_SECONDS; null when the gateway cannot be
 * read), and its state, which the price panel's badge asks /api/status for in the browser.
 */
export const dynamicParams = false;
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).home.meta;
  return pageMetadata({ lang, path: "/", title: t.title, description: t.description, absoluteTitle: true });
}

export default async function HomePage({ params }: PageParams) {
  const lang = await readLang(params);
  const prices = await getGatewayPrices(PUBLIC_TEST_GATEWAY);
  const view = homeView(lang, prices);
  const d = getDictionary(lang);
  return (
    <>
      <HomeIntro view={view} />
      <HowItWorks view={view} flow={d.flow} />
      <Limits view={view} playground={d.playground} scenario={playgroundScenario(prices)} />
      <TrySession view={view} />
      <SellerBento view={view} />
      <FaqSection view={view} />
      <ClosingBand view={view} />
    </>
  );
}
