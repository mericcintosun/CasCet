import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getGatewayPrices, type GatewayPrices } from "@/lib/gateway-prices";
import { GATEWAYS, gatewaysOn, type CasperNetwork, type Gateway } from "@/lib/gateways";
import { pageMetadata } from "@/lib/page-metadata";
import { TOOLS_COPY, networkHeading } from "@/lib/tools-page";
import { GatewayCard } from "./gateway-card";

// Each gateway's prices are read on the server and cached for two minutes (lib/gateway-prices.ts).
// The live state is read in the browser from /api/status, so the page stays static in between.
export const revalidate = 120;

export const metadata: Metadata = pageMetadata({
  path: "/tools",
  title: TOOLS_COPY.title,
  description: TOOLS_COPY.description,
});

function Section({
  id,
  network,
  gateways,
  prices,
  empty,
}: {
  id: string;
  network: CasperNetwork;
  gateways: readonly Gateway[];
  prices: ReadonlyMap<string, GatewayPrices | null>;
  empty: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="mt-12 sm:mt-16">
      <h2 id={`${id}-heading`} className="text-balance text-xl font-semibold tracking-tight sm:text-2xl">
        {networkHeading(network)}
      </h2>
      <div className="mt-6 space-y-6">
        {gateways.length === 0
          ? empty
          : gateways.map((gateway) => <GatewayCard key={gateway.id} gateway={gateway} prices={prices.get(gateway.id) ?? null} />)}
      </div>
    </section>
  );
}

/**
 * Paid tools: what an agent can pay for right now, whether each gateway is up,
 * and a setup with limits. It replaces /status (308 to #public-test-gateway).
 * Every gateway comes from the reviewed registry (lib/gateways.ts), grouped by
 * network; mainnet has none until design partners take payments there.
 */
export default async function ToolsPage() {
  const prices = new Map(await Promise.all(GATEWAYS.map(async (gateway) => [gateway.id, await getGatewayPrices(gateway)] as const)));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-3xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{TOOLS_COPY.heading}</h1>
        <p className="mt-4 text-pretty text-base text-muted-foreground sm:text-lg">{TOOLS_COPY.lead}</p>
      </div>

      <Section
        id="testnet"
        network="casper:casper-test"
        gateways={gatewaysOn("casper:casper-test")}
        prices={prices}
        empty={<p className="text-sm text-muted-foreground">{TOOLS_COPY.noTestnetGateway}</p>}
      />

      <Section
        id="mainnet"
        network="casper:casper"
        gateways={gatewaysOn("casper:casper")}
        prices={prices}
        empty={
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-start gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <p className="text-sm text-muted-foreground">{TOOLS_COPY.noMainnetGateway}</p>
              <Button asChild variant="outline" className="shrink-0">
                <Link href="/sell">
                  {TOOLS_COPY.sellHere}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </CardContent>
          </Card>
        }
      />
    </div>
  );
}
