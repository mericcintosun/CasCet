import type { Metadata } from "next";
import { ClosingBand } from "@/components/pages/home/closing-band";
import { FaqSection } from "@/components/pages/home/faq";
import { HowItWorks } from "@/components/pages/home/how-it-works";
import { HomeIntro } from "@/components/pages/home/intro";
import { Limits } from "@/components/pages/home/limits";
import { Sellers } from "@/components/pages/home/sellers";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { homeView } from "@/lib/home-view";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { playgroundScenario } from "@/lib/playground/scenario";

/**
 * Home ("/" and "/tr"), kept very simple (owner rule of 2026-12-11): the cinematic intro with beat 1 as the hero,
 * how it works (the flow diagram), the limits playground, the seller section, five questions and the closing band
 * (#try-it), all from lib/home-view.ts in the page's language. The playground's three test tools use the public
 * test gateway's live prices, read here on the server (rebuilt every `revalidate` seconds, the same as
 * PRICES_REVALIDATE_SECONDS; the pinned fallback prices when the gateway cannot be read).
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
  const view = homeView(lang);
  const d = getDictionary(lang);
  return (
    <>
      <HomeIntro view={view} />
      <HowItWorks view={view} flow={d.flow} />
      <Limits view={view} playground={d.playground} scenario={playgroundScenario(prices)} />
      <Sellers view={view} />
      <FaqSection view={view} />
      <ClosingBand view={view} />
    </>
  );
}
