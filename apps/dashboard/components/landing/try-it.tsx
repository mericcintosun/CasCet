import Link from "next/link";
import { GatewayStatusBadge } from "@/components/gateway-status-badge";
import { SectionHeading } from "@/components/landing/section-heading";
import { ExternalLink, SmartLink } from "@/components/links";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { pricingUrlOf, type GatewayPrices } from "@/lib/gateway-prices";
import { NETWORK_LABELS, PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { EXAMPLE_LIMITS, EXAMPLE_TOOL, PRESET_PER_CALL } from "@/lib/home-content";
import { formatUtcDateTime } from "@/lib/format-date";
import { homePriceRows } from "@/lib/home-prices";
import { SET_LIMITS_HREF, TEST_TOKENS_LABEL, TEST_TOKENS_NOTE, TEST_TOKENS_URL } from "@/lib/site";

/** The public block explorer of Casper testnet. */
const TESTNET_EXPLORER_URL = "https://testnet.cspr.live";

/**
 * Section 3: refusal first. An unfunded key already shows the limit working;
 * test tokens come after. Beside the steps, the public test gateway with its
 * live state (from /api/status, on the client) and its live prices (read on
 * the server by app/page.tsx; `prices` is null when they could not be read).
 */
export function TrySection({ prices }: { prices: GatewayPrices | null }) {
  return (
    <section id="try-it" aria-labelledby="try-title" className="border-y border-border bg-card">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <SectionHeading id="try-title" title="Try it on testnet">
            <p>See your limit refuse a payment before you fund anything.</p>
          </SectionHeading>

          <ol className="mt-10 space-y-6">
            <Step n={1} title="Make a throwaway key.">
              It takes one command on the setup page and needs no funds yet.
            </Step>
            <Step n={2} title="Add the bridge to Claude Code or Cursor.">
              The setup page already lists the test gateway&apos;s seller and token: copy one line (Claude Code) or one JSON
              block (Cursor).
            </Step>
            <Step n={3} title="Ask your agent for the CSPR price.">
              The tool costs {EXAMPLE_TOOL.price} test WCSPR, more than your limit of {PRESET_PER_CALL}, so the bridge refuses
              and nothing is signed. Then get test tokens, set the per-call limit to {EXAMPLE_LIMITS.perCall}, replace your setup
              with the new line, and ask again. This time it pays, and the payment shows on{" "}
              <ExternalLink href={TESTNET_EXPLORER_URL} className="font-medium text-foreground underline underline-offset-4">
                testnet.cspr.live
              </ExternalLink>
              .
            </Step>
          </ol>

          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild>
              <Link href={SET_LIMITS_HREF}>Open the setup</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/tools">See paid tools</Link>
            </Button>
            <Button asChild variant="outline">
              <SmartLink href={TEST_TOKENS_URL} aria-describedby="try-test-tokens-note">
                {TEST_TOKENS_LABEL}
              </SmartLink>
            </Button>
          </div>
          <p id="try-test-tokens-note" className="mt-3 text-sm text-muted-foreground">
            {TEST_TOKENS_NOTE}
          </p>
        </div>

        <GatewayCard prices={prices} />
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-sm font-medium"
        aria-hidden
      >
        {n}
      </span>
      <p className="min-w-0 pt-1 leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">{title}</span> {children}
      </p>
    </li>
  );
}

/** The public test gateway: live state, and one row per paid tool with its live price. */
function GatewayCard({ prices }: { prices: GatewayPrices | null }) {
  const rows = homePriceRows(PUBLIC_TEST_GATEWAY, prices);
  const asOf = prices ? formatUtcDateTime(prices.asOf) : null;
  return (
    <Card className="self-start bg-background">
      <CardHeader className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle className="text-base">
            <h3>{PUBLIC_TEST_GATEWAY.name}</h3>
          </CardTitle>
          <GatewayStatusBadge />
        </div>
        <CardDescription>
          {NETWORK_LABELS[PUBLIC_TEST_GATEWAY.network]} · paid in test tokens that have no value
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {rows ? (
          <ul className="divide-y divide-border border-y border-border">
            {rows.map((row) => (
              <li key={row.toolId} className="flex items-start justify-between gap-4 py-3">
                <code className="min-w-0 pt-0.5 font-mono text-sm [overflow-wrap:anywhere]">{row.toolId}</code>
                <span className="shrink-0 text-right text-sm">
                  {!row.listed ? (
                    <span className="text-muted-foreground">Not listed right now</span>
                  ) : (
                    <>
                      <span className="block font-medium">{row.usd ?? row.amount ?? "No price right now"}</span>
                      {row.usd && row.amount && <span className="block text-xs text-muted-foreground">{row.amount}</span>}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm leading-relaxed text-muted-foreground">
            The gateway&apos;s prices could not be read just now.{" "}
            <Link href={`/tools#${PUBLIC_TEST_GATEWAY.id}`} className="font-medium text-foreground underline underline-offset-4">
              Paid tools
            </Link>{" "}
            shows them with its live checks.
          </p>
        )}
        {rows && (
          <p className="mt-3 text-sm">
            <Link href={`/tools#${PUBLIC_TEST_GATEWAY.id}`} className="font-medium text-foreground underline underline-offset-4">
              See its live checks
            </Link>
          </p>
        )}
        {asOf && prices && (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Prices per call as of <time dateTime={prices.asOf}>{asOf}</time>. Source: the gateway&apos;s{" "}
            <ExternalLink href={PUBLIC_TEST_GATEWAY.discoveryUrl} className="underline underline-offset-4">
              x402.json
            </ExternalLink>{" "}
            and{" "}
            <ExternalLink href={pricingUrlOf(PUBLIC_TEST_GATEWAY)} className="underline underline-offset-4">
              /pricing
            </ExternalLink>
            .
          </p>
        )}
      </CardContent>
    </Card>
  );
}
