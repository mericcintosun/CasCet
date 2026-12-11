import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Coins } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { SmartLink } from "@/components/links";
import { LogoMark } from "@/components/site/logo";
import { rich } from "@/components/i18n/rich";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { Lang } from "@/lib/i18n/config";
import { localizedHref } from "@/lib/i18n/paths";
import { APPLY_ID } from "@/lib/sell-content";
import { PARTNER_CONTACT } from "@/lib/site";

const OFFER_ROWS = ["for", "get", "ask", "goal"] as const;

/**
 * The design partner offer (#apply), in the old FinalCta band: aurora, the logo tile, a centered h2 with one
 * gradient phrase, then the offer as a card-lift Card of bulleted rows, the fee line and the contact button.
 */
export function ApplyBand({ lang, t, facts }: { lang: Lang; t: SellDictionary["apply"]; facts: CommonDictionary["facts"] }) {
  return (
    <section id={APPLY_ID} className="relative scroll-mt-20 overflow-hidden border-y border-border">
      <div aria-hidden className="aurora absolute inset-0 opacity-70" />
      <div className="relative mx-auto max-w-3xl px-6 py-28 text-center">
        <Reveal>
          <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/25">
            <LogoMark className="h-6 w-6" />
          </div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{t.eyebrow}</p>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            {rich(t.title, { em: (s) => <span className="text-gradient">{s}</span> })}
          </h2>
          <Badge variant="outline" className="mt-6 border-primary/30 font-mono text-[11px] text-primary">
            {t.when}
          </Badge>
          <p className="mx-auto mt-5 max-w-xl text-pretty leading-relaxed text-muted-foreground">{t.lead}</p>
        </Reveal>

        <Reveal delay={120}>
          <div className="card-lift mx-auto mt-10 max-w-2xl rounded-2xl border border-border bg-card p-6 text-left sm:p-8">
            <dl className="space-y-5">
              {OFFER_ROWS.map((key) => (
                <div key={key} className="grid gap-1 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6">
                  <dt className="flex gap-2.5 text-sm font-medium text-foreground">
                    <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                    {t.offer[key].term}
                  </dt>
                  <dd className="pl-3.5 text-sm leading-relaxed text-muted-foreground sm:pl-0">
                    {rich(t.offer[key].detail, {
                      link: (s) => (
                        <Link
                          href={localizedHref(lang, "/tools")}
                          className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary"
                        >
                          {s}
                        </Link>
                      ),
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>

        {/* The fine-print line, with its icon inline so a wrapped line stays centered on phones. */}
        <p className="mt-8 text-pretty text-xs text-muted-foreground">
          <Coins aria-hidden className="mr-2 inline h-3.5 w-3.5 -translate-y-px text-primary" />
          {facts.feeLine}
        </p>
        <div className="mt-6 flex flex-col items-center gap-3">
          <Button asChild size="lg" className="gap-2">
            <SmartLink href={PARTNER_CONTACT.href} icon={false}>
              {facts.becomePartner}
              <ArrowUpRight aria-hidden className="h-4 w-4" />
            </SmartLink>
          </Button>
          <p className="font-mono text-xs text-muted-foreground">{facts.replyTime}</p>
        </div>
      </div>
    </section>
  );
}
