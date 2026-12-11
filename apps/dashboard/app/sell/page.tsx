import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartLink } from "@/components/links";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import {
  APPLY_ID,
  APPLY_TITLE,
  DIY_BUTTON_LABEL,
  DIY_ID,
  DIY_LEAD,
  DIY_NOTE,
  DIY_TITLE,
  DIY_TRIGGER,
  FAQ,
  FAQ_TITLE,
  OFFER,
  PAYMENT_FACTS,
  PAYMENT_TITLE,
  PRICE_LIMIT_NOTE,
  SELL_DESCRIPTION,
  SELL_EYEBROW,
  SELL_LEAD,
  SELL_STATUS,
  SELL_TITLE,
  STEPS,
  STEPS_TITLE,
  type SellFact,
} from "@/lib/sell-content";
import { liveRatesOf } from "@/lib/sell-setup";
import { HEADLINE, PARTNER_CONTACT, X_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { DoItYourself } from "./do-it-yourself";
import { RichTextView } from "./rich-text";

// The setup form prefills the public test gateway's live rates: rebuilt as often as they are read (lib/gateway-prices.ts).
export const revalidate = 120;

// A page's openGraph and twitter replace the layout's, so they repeat its image and site fields.
const SHARE_TITLE = `${SELL_TITLE} · CasCet`;
const SHARE_IMAGE_ALT = `CasCet: ${HEADLINE}`;
const X_HANDLE = `@${new URL(X_URL).pathname.split("/").filter(Boolean)[0]}`;

export const metadata: Metadata = {
  title: SELL_TITLE,
  description: SELL_DESCRIPTION,
  alternates: { canonical: "/sell" },
  openGraph: {
    type: "website",
    url: "/sell",
    siteName: "CasCet",
    title: SHARE_TITLE,
    description: SELL_DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: SHARE_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    site: X_HANDLE,
    creator: X_HANDLE,
    title: SHARE_TITLE,
    description: SELL_DESCRIPTION,
    images: [{ url: "/og.png", alt: SHARE_IMAGE_ALT }],
  },
};

const CONTAINER = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const SECTION = "border-t border-border";
const H2 = "text-balance text-2xl font-semibold tracking-tight sm:text-3xl";
/** Heading on the left, content on the right, from lg up. */
const SPLIT = "grid gap-8 py-16 sm:py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12";

/** A definition list of terms and their explanations. */
function FactList({ facts, className }: { facts: readonly SellFact[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-border", className)}>
      {facts.map((fact) => (
        <div key={fact.term} className="grid gap-1 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6">
          <dt className="text-sm font-medium text-foreground">{fact.term}</dt>
          <dd className="text-sm leading-relaxed text-muted-foreground">
            <RichTextView text={fact.detail} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * /sell: turns a team with a data or AI API into a design partner, through one
 * contact button, and lets a developer set up a paid gateway on testnet alone.
 * The copy lives in lib/sell-content.ts; the layout provides <main>, the
 * header and the footer.
 */
export default async function SellPage() {
  const rates = liveRatesOf(await getGatewayPrices(PUBLIC_TEST_GATEWAY));

  return (
    <>
      <section aria-labelledby="sell-title">
        <div className={cn(CONTAINER, "py-16 sm:py-24")}>
          <div className="max-w-3xl">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{SELL_EYEBROW}</p>
            <h1 id="sell-title" className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              {SELL_TITLE}
            </h1>
            <p className="mt-5 text-pretty text-lg leading-relaxed text-muted-foreground">{SELL_LEAD}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {/* In-page anchors: plain links, so the browser scrolls and the setup opens (app/sell/do-it-yourself.tsx). */}
              <Button asChild size="lg">
                <a href={`#${APPLY_ID}`}>{PARTNER_CONTACT.label}</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={`#${DIY_ID}`}>{DIY_BUTTON_LABEL}</a>
              </Button>
            </div>
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              <span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full bg-success align-middle" />
              {SELL_STATUS}
              <span aria-hidden className="mx-2">
                ·
              </span>
              <Link
                href={`/tools#${PUBLIC_TEST_GATEWAY.id}`}
                className="whitespace-nowrap font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary"
              >
                Live checks
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="steps-title" className={SECTION}>
        <div className={cn(CONTAINER, "py-16 sm:py-20")}>
          <h2 id="steps-title" className={H2}>
            {STEPS_TITLE}
          </h2>
          <ol className="mt-8 grid gap-4 lg:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex min-w-0">
                <Card className="flex w-full min-w-0 flex-col">
                  <CardHeader className="space-y-3 p-4 sm:p-6">
                    <span
                      aria-hidden
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border font-mono text-xs text-muted-foreground"
                    >
                      {index + 1}
                    </span>
                    <CardTitle className="text-lg">
                      <h3>{step.title}</h3>
                    </CardTitle>
                    <CardDescription className="leading-relaxed">{step.body}</CardDescription>
                  </CardHeader>
                  {step.code && (
                    <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                      <figure>
                        <figcaption className="mb-1.5 text-xs text-muted-foreground">{step.code.caption}</figcaption>
                        <pre className="overflow-x-auto rounded-md border border-border bg-secondary p-3 font-mono text-[11px] leading-relaxed text-foreground">
                          <code>{step.code.text}</code>
                        </pre>
                      </figure>
                    </CardContent>
                  )}
                </Card>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted-foreground">{PRICE_LIMIT_NOTE}</p>
        </div>
      </section>

      <section id={APPLY_ID} aria-labelledby="apply-title" className={cn(SECTION, "bg-secondary/40")}>
        <div className={cn(CONTAINER, SPLIT)}>
          <div>
            <h2 id="apply-title" className={H2}>
              {APPLY_TITLE}
            </h2>
            <div className="mt-8 flex flex-col items-start gap-3">
              <Button asChild size="lg">
                <SmartLink href={PARTNER_CONTACT.href}>{PARTNER_CONTACT.label}</SmartLink>
              </Button>
              <p className="text-sm text-muted-foreground">{PARTNER_CONTACT.replyTime}</p>
            </div>
          </div>
          <Card>
            <CardContent className="px-5 py-1 sm:px-6">
              <FactList facts={OFFER} />
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-labelledby="paid-title" className={SECTION}>
        <div className={cn(CONTAINER, SPLIT)}>
          <h2 id="paid-title" className={H2}>
            {PAYMENT_TITLE}
          </h2>
          <FactList facts={PAYMENT_FACTS} className="border-y border-border" />
        </div>
      </section>

      <section aria-labelledby="faq-title" className={SECTION}>
        <div className={cn(CONTAINER, SPLIT)}>
          <h2 id="faq-title" className={H2}>
            {FAQ_TITLE}
          </h2>
          <Accordion type="multiple" className="border-t border-border">
            {FAQ.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger>{item.question}</AccordionTrigger>
                <AccordionContent>
                  <RichTextView text={item.answer} />
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section id={DIY_ID} aria-labelledby="diy-title" className={SECTION}>
        <div className={cn(CONTAINER, "py-16 sm:py-20")}>
          <div className="max-w-3xl">
            <h2 id="diy-title" className={H2}>
              {DIY_TITLE}
            </h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">{DIY_LEAD}</p>
            <Alert role="note" className="mt-6">
              <Info aria-hidden />
              <AlertDescription>{DIY_NOTE}</AlertDescription>
            </Alert>
          </div>
          <div className="mt-8">
            <DoItYourself anchorId={DIY_ID} trigger={DIY_TRIGGER} rates={rates} />
          </div>
        </div>
      </section>
    </>
  );
}
