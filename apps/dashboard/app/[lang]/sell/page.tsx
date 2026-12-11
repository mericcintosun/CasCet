import type { Metadata } from "next";
import { DoItYourself } from "@/components/pages/sell/do-it-yourself";
import { HowSellingWorks } from "@/components/pages/sell/how-selling-works";
import { PartnerSheet } from "@/components/pages/sell/partner-sheet";
import { SellFaq } from "@/components/pages/sell/sell-faq";
import { SellHeader } from "@/components/pages/sell/sell-header";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { sellPageView } from "@/lib/sell-page";
import { liveRatesOf } from "@/lib/sell-setup";

/**
 * /sell and /tr/sell: the seller page. lib/sell-page.ts builds the view from lib/i18n/{en,tr}/sell.ts and the public
 * test gateway's live prices; each section is one component of components/pages/sell.
 */
export const dynamicParams = false;
// The estimator, the Price step and the setup form read the public test gateway's live prices: rebuilt as often as
// they are read (lib/gateway-prices.ts).
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).sell.meta;
  return pageMetadata({ lang, path: "/sell", title: t.title, description: t.description });
}

export default async function SellPage({ params }: PageParams) {
  const lang = await readLang(params);
  const prices = await getGatewayPrices(PUBLIC_TEST_GATEWAY);
  const view = sellPageView(lang, prices);

  return (
    <>
      <SellHeader view={view} />
      <HowSellingWorks id={view.ids.how} steps={view.steps} lang={lang} />
      <PartnerSheet id={view.ids.apply} apply={view.apply} lang={lang} />
      <SellFaq id={view.ids.faq} faq={view.faq} />
      <DoItYourself id={view.ids.diy} view={view} rates={liveRatesOf(prices)} />
    </>
  );
}
