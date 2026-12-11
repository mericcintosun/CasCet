import * as React from "react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/links";
import { GlossaryTerm } from "@/components/shared/glossary-term";
import { SectionHeading } from "@/components/shared/section-heading";
import type { GlossaryKey } from "@/lib/glossary";
import type { SellPageView } from "@/lib/sell-page";
import { FaqAccordion } from "./faq-accordion";

/** The words a seller meets in these answers, explained on demand beside them. */
const WORDS: readonly GlossaryKey[] = ["x402", "mcp", "wcspr", "facilitator", "testnet"];

const CODE = (s: string) => <code className="font-mono text-[0.92em] text-foreground">{s}</code>;
const LINK_CLASS = "text-foreground underline decoration-border underline-offset-4 transition-colors duration-micro hover:decoration-primary";

/** An answer's <link> part: a link to the answer's href, or plain text when it has none. */
function linkTo(href: string | null) {
  if (!href) return (s: string) => s;
  return (s: string) => (
    <ExternalLink href={href} className={LINK_CLASS}>
      {s}
    </ExternalLink>
  );
}

export interface SellFaqProps {
  id: string;
  faq: SellPageView["faq"];
}

/**
 * #faq, "Before you decide": the heading stays in view on the left with the glossary chips under it, the answers
 * fold open on the right (each with its own anchor). Every answer is true of @cascet/cli 0.1.1.
 */
export function SellFaq({ id, faq }: SellFaqProps) {
  const titleId = `${id}-title`;
  const items = faq.items.map((item) => ({
    anchor: item.anchor,
    q: item.q,
    a: rich(item.a, { code: CODE, link: linkTo(item.href) }),
  }));

  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <div className="site-grid gap-y-10">
          <div className="col-span-4 md:col-span-6 lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <SectionHeading id={titleId} title={faq.title} />
              <p className="mt-8 text-sm text-muted-foreground">{faq.glossaryTitle}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {WORDS.map((word) => (
                  <li key={word}>
                    <GlossaryTerm term={word} variant="chip" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="col-span-4 md:col-span-6 lg:col-span-8">
            <FaqAccordion items={items} />
          </div>
        </div>
      </div>
    </section>
  );
}
