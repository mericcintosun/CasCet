import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { ExternalLink } from "@/components/links";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { EXAMPLE_LIMITS, EXAMPLE_NETWORK_LABEL, EXAMPLE_REFUSED_PRICE, EXAMPLE_TOOL } from "@/lib/home-content";
import { COHORT, HEADLINE, SET_LIMITS_HREF, SET_LIMITS_LABEL, STATUS_LINE } from "@/lib/site";
import { cn } from "@/lib/utils";

/** What a visitor can rely on, in one line under the buttons. */
const TRUST_LINE = [
  "Open source (Apache-2.0)",
  "Listed in the official MCP Registry",
  "Payments go straight from buyer to seller",
  "Internal security reviews, not externally audited",
];

/**
 * Section 1: the status pill, the approved headline, what the limits do, the
 * buyer's button and the seller's button, the trust line, and the limits card
 * of og.png rebuilt as a themed Card with one paid and one refused payment.
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="border-b border-border">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16 lg:py-24">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/tools#${PUBLIC_TEST_GATEWAY.id}`}
              className={cn(badgeVariants({ variant: "outline" }), "gap-1.5 rounded-full bg-background px-3 py-1.5 transition-colors hover:bg-secondary")}
            >
              {STATUS_LINE}
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
            </Link>
            {COHORT && (
              <ExternalLink
                href={COHORT.href}
                className={cn(badgeVariants({ variant: "secondary" }), "rounded-full px-3 py-1.5 transition-colors hover:bg-secondary/80")}
              >
                {COHORT.text}
              </ExternalLink>
            )}
          </div>

          <h1 id="hero-title" className="mt-6 text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            {HEADLINE}
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
            Your agent pays for MCP tools one call at a time, but only to the sellers you allow, in the tokens you allow, and up
            to the amounts you set. Anything else is refused before a payment is signed.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href={SET_LIMITS_HREF}>
                {SET_LIMITS_LABEL}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sell">Sell your tools to agents</Link>
            </Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Starts on Casper testnet. No tokens needed to see a refusal.</p>

          {/* Every item starts with its dot, and the list is pulled left by one dot's width
              inside a clipping box: the dot that starts each line is cut off, so a wrapped
              line never begins with a separator. */}
          <div className="mt-8 overflow-hidden">
            <ul className="-ml-5 flex flex-wrap gap-y-1.5 text-sm text-muted-foreground">
              {TRUST_LINE.map((item) => (
                <li key={item} className="flex">
                  <span aria-hidden className="w-5 shrink-0 text-center">
                    ·
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <LimitsCard />
      </div>
    </section>
  );
}

/** The limits card of og.png, in theme colors and real text: four limits, then one paid and one refused payment. */
function LimitsCard() {
  const limits: [string, string][] = [
    ["Seller", "on your list"],
    ["Token", "Wrapped CSPR"],
    ["Most per call", EXAMPLE_LIMITS.perCall],
    ["Most per session", EXAMPLE_LIMITS.perSession],
  ];
  return (
    <Card role="figure" aria-labelledby="limits-card-title" className="mx-auto w-full max-w-md overflow-hidden shadow-md lg:mx-0 lg:justify-self-end">
      <CardHeader className="border-b border-border px-5 py-4">
        <CardTitle id="limits-card-title" className="text-base">
          Your agent&apos;s limits
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 py-1">
        <dl className="divide-y divide-border text-sm">
          {limits.map(([name, value]) => (
            <div key={name} className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="font-mono font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
      <ul className="divide-y divide-border border-t border-border text-sm">
        <Outcome paid ask={`${EXAMPLE_TOOL.id} asks ${EXAMPLE_TOOL.price}`} result={`paid, settled on ${EXAMPLE_NETWORK_LABEL}`} />
        <Outcome ask={`a tool asks ${EXAMPLE_REFUSED_PRICE}`} result="refused · nothing signed, nothing spent" />
      </ul>
    </Card>
  );
}

function Outcome({ paid = false, ask, result }: { paid?: boolean; ask: string; result: string }) {
  const Icon = paid ? Check : X;
  return (
    <li className={cn("flex gap-3 px-5 py-4", paid ? "bg-success/10" : "bg-destructive/10")}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", paid ? "text-success" : "text-destructive")} aria-hidden />
      <p className="min-w-0">
        <span className="break-words font-mono">{ask}</span>
        <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 align-[-2px] text-muted-foreground" aria-hidden />
        <span className="sr-only">: </span>
        <span className={cn("font-medium", paid ? "text-success" : "text-destructive")}>{result}</span>
      </p>
    </li>
  );
}
