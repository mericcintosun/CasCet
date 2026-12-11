import type { Metadata } from "next";
import { ClosingBand } from "@/components/pages/home/closing-band";
import { FaqSection } from "@/components/pages/home/faq";
import { HowItWorks } from "@/components/pages/home/how-it-works";
import { HomeIntro } from "@/components/pages/home/intro";
import { Limits } from "@/components/pages/home/limits";
import { Sellers } from "@/components/pages/home/sellers";
import { homeView } from "@/lib/home-view";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";

/**
 * Home ("/" and "/tr"), kept very simple (owner rule of 2026-12-11): the cinematic intro with beat 1 as the hero,
 * how it works (the flow diagram), the limits playground, the seller section, five questions and the closing band
 * (#try-it), all from lib/home-view.ts in the page's language. Nothing is read from a network: the page is static.
 */
export const dynamicParams = false;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).home.meta;
  return pageMetadata({ lang, path: "/", title: t.title, description: t.description, absoluteTitle: true });
}

export default async function HomePage({ params }: PageParams) {
  const lang = await readLang(params);
  const view = homeView(lang);
  const d = getDictionary(lang);
  return (
    <>
      <HomeIntro view={view} />
      <HowItWorks view={view} flow={d.flow} />
      <Limits view={view} playground={d.playground} />
      <Sellers view={view} />
      <FaqSection view={view} />
      <ClosingBand view={view} />
    </>
  );
}
