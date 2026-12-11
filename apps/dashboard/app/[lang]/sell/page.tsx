import type { Metadata } from "next";
import { ArrowRight, Info, Wrench } from "lucide-react";
import { ApplyBand } from "@/components/pages/sell/apply-band";
import { DoItYourself } from "@/components/pages/sell/do-it-yourself";
import { SellSteps } from "@/components/pages/sell/sell-steps";
import { Section, StatusTag, FinePrint } from "@/components/site/section";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/links";
import { Reveal } from "@/components/landing/reveal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getGatewayPrices } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";
import { sellPageView } from "@/lib/sell-page";
import { liveRatesOf } from "@/lib/sell-setup";

/** /sell and /tr/sell: the seller page. The text is lib/i18n/{en,tr}/sell.ts, resolved by lib/sell-page.ts. */
export const dynamicParams = false;
// The setup form prefills the public test gateway's live rates: rebuilt as often as they are read (lib/gateway-prices.ts).
export const revalidate = 120;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).sell.meta;
  return pageMetadata({ lang, path: "/sell", title: t.title, description: t.description });
}

const CODE = (s: string) => <code className="font-mono text-foreground">{s}</code>;
const LINK_CLASS = "text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary";

/** An answer's <link> part: a link to its source, or the plain text when the answer has none. */
function faqLink(href: string | null, text: string) {
  if (!href) return text;
  return (
    <ExternalLink href={href} className={LINK_CLASS}>
      {text}
    </ExternalLink>
  );
}

export default async function SellPage({ params }: PageParams) {
  const lang = await readLang(params);
  const v = sellPageView(lang);
  const rates = liveRatesOf(await getGatewayPrices(PUBLIC_TEST_GATEWAY));

  return (
    <>
      {/* Title block: the old hero atmosphere (aurora, grain), the status tag, h1, one lead and two buttons. */}
      <section className="grain relative overflow-hidden border-b border-border">
        <div aria-hidden className="aurora absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pb-24 sm:pt-24">
          <StatusTag className="mb-6">{v.statusLine}</StatusTag>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{v.header.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{v.header.title}</h1>
          <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">{v.header.lead}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            {/* In-page anchors: plain links, so the browser scrolls and the do-it-yourself item opens. */}
            <Button asChild size="lg" className="gap-2">
              <a href={`#${v.applyId}`}>
                {v.header.applyButton}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="gap-2">
              <a href={`#${v.diyId}`}>
                <Wrench aria-hidden className="h-4 w-4" />
                {v.header.diyButton}
              </a>
            </Button>
          </div>
        </div>
      </section>

      <Section
        id="how-selling-works"
        eyebrow={v.steps.eyebrow}
        title={rich(v.steps.title, { em: (s) => <span className="text-gradient">{s}</span> })}
        lead={v.steps.lead}
      >
        <SellSteps steps={v.steps.items} railLabel={v.steps.railLabel} stepOf={v.steps.stepOf} />
        <Reveal>
          <FinePrint icon={Info} className="mt-12 max-w-3xl items-start [&>svg]:mt-0.5">
            {v.steps.priceLimitNote}
          </FinePrint>
        </Reveal>
      </Section>

      <ApplyBand lang={lang} t={v.apply} facts={getDictionary(lang).common.facts} />

      <Section id="faq" eyebrow={v.faq.eyebrow} title={v.faq.title} centered>
        <Accordion type="single" collapsible className="text-left">
          {v.faq.items.map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger>{item.q}</AccordionTrigger>
              {/* forceMount: every answer is in the server HTML. Radix then leaves a closed item visible, so the
                  answer hides itself while its item is closed (the content element carries data-state). */}
              <AccordionContent forceMount className="[[data-state=closed]>&]:hidden">
                {rich(item.a, {
                  code: CODE,
                  link: (s) => faqLink(item.href, s),
                })}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Section>

      <Section id={v.diyId} eyebrow={v.diy.eyebrow} title={v.diy.title} lead={rich(v.diy.lead, { code: CODE })} band>
        <Alert role="note" className="mb-6 max-w-3xl">
          <Info aria-hidden />
          <AlertDescription>{v.diy.note}</AlertDescription>
        </Alert>
        <DoItYourself anchorId={v.diyId} trigger={v.diy.trigger} loading={v.diy.loading} t={v.wizard} tokens={v.tokens} rates={rates} />
      </Section>
    </>
  );
}
