import type { Metadata } from "next";
import { ClosingBand } from "@/components/landing/closing-band";
import { FaqSection } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { LimitsSection } from "@/components/landing/limits";
import { SellersSection } from "@/components/landing/sellers";
import { StatusSection } from "@/components/landing/status-table";
import { TrySection } from "@/components/landing/try-it";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { pageMetadata } from "@/lib/page-metadata";
import { STATUS_LINE, TAGLINE } from "@/lib/site";

/** Rebuilt as often as the gateway prices it shows (PRICES_REVALIDATE_SECONDS); Next needs a literal here. */
export const revalidate = 120;

export const metadata: Metadata = pageMetadata({
  path: "/",
  title: `CasCet · ${TAGLINE}`,
  description: `Your AI agent pays for MCP tools one call at a time, only to the sellers, in the tokens and up to the amounts you allow. ${STATUS_LINE}.`,
  absoluteTitle: true,
});

/**
 * The homepage: six sections and a closing band, inside the shared header,
 * <main id="main"> and footer of app/layout.tsx. One h1 (the hero) and one h2
 * per section. Live data: the public test gateway's prices, read here on the
 * server (cached for `revalidate` seconds; null when the gateway cannot be
 * read), and its state, which the card's badge asks /api/status for.
 */
export default async function HomePage() {
  const prices = await getGatewayPrices(PUBLIC_TEST_GATEWAY);
  return (
    <>
      <Hero />
      <LimitsSection />
      <TrySection prices={prices} />
      <SellersSection />
      <StatusSection />
      <FaqSection />
      <ClosingBand />
    </>
  );
}
