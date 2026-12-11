import type { Metadata } from "next";
import { Suspense } from "react";
import { BeforeYouStart } from "@/components/connect/before-you-start";
import { ConnectBuilder } from "@/components/connect/connect-builder";
import { gatewayQuote, type GatewayQuote } from "@/lib/connect-config";
import { tokenSuggestions } from "@/lib/connect-tokens";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { CONNECT_PRESETS, getGateway } from "@/lib/gateways";
import { pageMetadata } from "@/lib/page-metadata";

// The live prices behind "≈ $" and the per-call hint: rebuilt as often as lib/gateway-prices.ts reads them.
export const revalidate = 120;

const TITLE = "Set your agent's spending limits";

export const metadata: Metadata = pageMetadata({
  path: "/connect",
  title: TITLE,
  description: "Choose who your AI agent may pay, in which token and how much, then copy one line into Claude Code, Cursor or any MCP host.",
});

/** The live prices of every preset's gateway, condensed for the builder. A gateway that cannot be read is left out. */
async function presetQuotes(): Promise<GatewayQuote[]> {
  const ids = [...new Set(Object.values(CONNECT_PRESETS).map((p) => p.gatewayId))];
  const quotes = await Promise.all(
    ids.map(async (id) => {
      const gateway = getGateway(id);
      return gateway ? gatewayQuote(gateway, await getGatewayPrices(gateway)) : null;
    }),
  );
  return quotes.filter((q): q is GatewayQuote => q !== null);
}

export default async function ConnectPage() {
  const quotes = await presetQuotes();
  return (
    <div className="mx-auto max-w-4xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{TITLE}</h1>
        <p className="text-pretty text-muted-foreground">
          Pick a gateway, decide who your agent may pay, in which token and how much, then copy one line into Claude Code, Cursor or
          any MCP host. Everything runs in your browser; nothing is sent anywhere.
        </p>
      </div>

      <BeforeYouStart />

      {/* useSearchParams: the form is rendered in the browser, from the link's ?preset= and other parameters. */}
      <Suspense
        fallback={
          <p role="status" className="min-h-[40rem] text-sm text-muted-foreground">
            Loading the form…
          </p>
        }
      >
        <ConnectBuilder quotes={quotes} suggestions={tokenSuggestions()} />
      </Suspense>
    </div>
  );
}
