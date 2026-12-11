import type { Metadata } from "next";
import { HomeIntro } from "@/components/pages/home/intro";
import { Closing, ForSellers, HomeFaqSection, HowItWorks, Limits, TryIt } from "@/components/pages/home/sections";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { homeView } from "@/lib/home-view";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";

/**
 * Home ("/" and "/tr"): the old cinematic intro with beat 1 as the hero, then five sections and the closing
 * band, all from lib/home-view.ts in the page's language. Live data: the public test gateway's prices, read
 * here on the server (rebuilt every `revalidate` seconds, the same as PRICES_REVALIDATE_SECONDS; null when the
 * gateway cannot be read), and its state, which the price card's badge asks /api/status for in the browser.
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
  const view = homeView(lang, await getGatewayPrices(PUBLIC_TEST_GATEWAY));
  return (
    <>
      <HomeIntro view={view} />
      <HowItWorks view={view} />
      <Limits view={view} />
      <TryIt view={view} />
      <ForSellers view={view} />
      <HomeFaqSection view={view} />
      <Closing view={view} />
    </>
  );
}
