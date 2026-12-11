import Link from "next/link";
import { SectionHeading } from "@/components/landing/section-heading";
import { SmartLink } from "@/components/links";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PARTNER_CONTACT, PARTNER_COUNT_TEXT } from "@/lib/site";

// Prices are US dollar amounts: @cascet/core's price schema accepts only "$…" (see lib/sell-content.ts).
const SELLER_STEPS = ["Wrap your server", "Price each tool in US dollars", "Get paid per call. CasCet never holds the money."];

/** Section 4: why agents with a budget are good buyers, the three seller steps and the design-partner offer. */
export function SellersSection() {
  return (
    <section id="for-sellers" aria-labelledby="sellers-title">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0">
          <SectionHeading id="sellers-title" eyebrow="For teams with data or AI APIs" title="Sell your tools to agents that come with a budget">
            <p>
              People let their agents pay when they can cap the bill. Put a price on each tool of your MCP server with one
              command and no code changes, and get paid per call, straight to your Casper account.
            </p>
          </SectionHeading>
          <ol className="mt-8 space-y-3">
            {SELLER_STEPS.map((step, i) => (
              <li key={step} className="flex items-start gap-3">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border font-mono text-xs font-medium"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <span className="pt-0.5 font-medium">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <Card className="self-start border-primary/50">
          <CardHeader>
            <CardTitle className="text-lg">
              <h3>Design partners, January to March 2027</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="leading-relaxed text-muted-foreground">
              We are looking for {PARTNER_COUNT_TEXT} teams whose data or AI tools agents call again and again. You get free
              setup by CasCet&apos;s maintainer, help with pricing, a listing on{" "}
              <Link href="/tools" className="font-medium text-foreground underline underline-offset-4">
                Paid tools
              </Link>{" "}
              and a feedback call every two weeks. With your OK, we publish the results together, however small.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild>
                <SmartLink href={PARTNER_CONTACT.href}>{PARTNER_CONTACT.label}</SmartLink>
              </Button>
              <Button asChild variant="outline">
                <Link href="/sell">How selling works</Link>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{PARTNER_CONTACT.replyTime}</p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
