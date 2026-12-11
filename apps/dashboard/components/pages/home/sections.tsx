import Link from "next/link";
import { ArrowRight, Coins, Gauge, Github, Handshake, Plug, Tag, UserCheck, Wallet } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { Reveal } from "@/components/landing/reveal";
import { ExternalLink, SmartLink } from "@/components/links";
import { Details } from "@/components/site/faq";
import { FinalCta } from "@/components/site/final-cta";
import { IconTile, Section } from "@/components/site/section";
import { TERM, TerminalCard } from "@/components/site/terminal-card";
import { HOW_IT_WORKS_ID } from "@/components/site-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { pricingUrlOf } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { HOME_IDS, PUBLIC_TEST_GATEWAY_HREF, TESTNET_EXPLORER_URL, type HomeView } from "@/lib/home-view";
import { localizedHref } from "@/lib/i18n/paths";
import { GITHUB_URL, PARTNER_CONTACT, SET_LIMITS_HREF, TEST_TOKENS_URL } from "@/lib/site";
import { GatewayStatusBadge } from "@/components/site/gateway-status-badge";
import { HomeFaq } from "./home-faq";
import { StepRail } from "./step-rail";

const gradient = (s: string) => <span className="text-gradient">{s}</span>;
const lift = (s: string) => <span className="text-foreground">{s}</span>;
const INLINE_LINK = "font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-primary";
const TEXT_CTA = "inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-opacity hover:opacity-80";
const EYEBROW = "font-mono text-xs uppercase tracking-[0.2em] text-primary";
const H2 = "mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl";

/* ── 1. How it works: the old step rail ─────────────────────────────────── */
export function HowItWorks({ view }: { view: HomeView }) {
  const t = view.how;
  return (
    <Section id={HOW_IT_WORKS_ID} eyebrow={t.eyebrow} title={rich(t.title, { em: gradient })}>
      <Reveal>
        <StepRail steps={t.steps} label={t.railLabel} />
      </Reveal>
    </Section>
  );
}

/* ── 2. Spending limits: four cards, the refusal terminal, the folded details ── */
const LIMIT_ICONS = [UserCheck, Coins, Gauge, Wallet] as const;

export function Limits({ view }: { view: HomeView }) {
  const t = view.limits;
  const r = t.refusal;
  return (
    <Section id={HOME_IDS.limits} eyebrow={t.eyebrow} title={rich(t.title, { em: gradient })} lead={rich(t.lead, { strong: lift })}>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {t.items.map((item, i) => (
          <li key={item.env} className="min-w-0">
            <Reveal delay={(i % 4) * 60} className="h-full">
              <Card className="h-full">
                <CardHeader>
                  <IconTile icon={LIMIT_ICONS[i] ?? Wallet} className="mb-3" />
                  <CardTitle className="text-base">
                    <h3>{item.title}</h3>
                  </CardTitle>
                  <CardDescription lang="en" className="break-all font-mono text-[11px]">
                    {item.env}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </CardContent>
              </Card>
            </Reveal>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Reveal className="min-w-0">
          <TerminalCard title={r.title} className="[&_pre]:whitespace-pre-wrap [&_pre]:break-words sm:[&_pre]:whitespace-pre">
            <span className={TERM.comment}>{r.commentRules}</span>
            {"\n"}
            {/* program output: the bridge's own words, English in both languages */}
            <span lang="en">
              {r.output.perCallEnv}
              <span className={TERM.value}>{r.output.perCallRaw}</span>
              {"\n"}
              {r.output.sessionEnv}
              <span className={TERM.value}>{r.output.sessionRaw}</span>
            </span>
            {"\n\n"}
            <span className={TERM.comment}>{r.commentAsk}</span>
            {"\n"}
            <span lang="en">
              <span className={TERM.request}>{r.output.request}</span>
              {"\n"}
              <span className={TERM.comment}>{r.output.amount}</span>
              {"\n\n"}
              <span className={TERM.refused}>{r.output.refused}</span>
              {r.output.refusedDetail}
              {"\n\n"}
              <span className={TERM.ok}>{r.output.ok}</span>
            </span>
          </TerminalCard>
        </Reveal>
        <Reveal delay={120} className="min-w-0">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <p className="text-sm leading-relaxed text-muted-foreground">{r.footnote}</p>
              <Details
                items={[
                  {
                    q: t.details.trigger,
                    a: (
                      <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                        {t.details.items.map((item, i) => (
                          <li key={i} className="flex gap-2.5">
                            <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                            <span>{rich(item, { strong: lift })}</span>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                ]}
                className="border-t border-border"
              />
            </CardContent>
          </Card>
        </Reveal>
      </div>
    </Section>
  );
}

/* ── 3. Try it on testnet: a band with the steps and the live gateway card ─── */
export function TryIt({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.try;
  const card = t.card;
  const toolsHref = localizedHref(lang, PUBLIC_TEST_GATEWAY_HREF);
  return (
    <section id={HOME_IDS.tryIt} className="scroll-mt-20 border-y border-border bg-card/30">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-12 px-6 py-24 lg:grid-cols-2">
        <div className="min-w-0">
          <Reveal>
            <p className={EYEBROW}>{t.eyebrow}</p>
            <h2 className={H2}>{rich(t.title, { em: gradient })}</h2>
            <p className="mt-5 text-pretty leading-relaxed text-muted-foreground">{t.lead}</p>
          </Reveal>
          <ol aria-label={t.stepsLabel} className="mt-10 space-y-6">
            {t.steps.map((step, i) => (
              <li key={i}>
                <Reveal delay={i * 60} className="flex gap-4">
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 font-mono text-sm font-semibold text-primary"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 pt-1">
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {rich(step.body, {
                        link: (s) => (
                          <ExternalLink href={TESTNET_EXPLORER_URL} className={INLINE_LINK}>
                            {s}
                          </ExternalLink>
                        ),
                      })}
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal className="mt-10">
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="gap-2">
                <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
                  {t.openSetup}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="gap-2">
                <ExternalLink href={TEST_TOKENS_URL} aria-describedby="try-test-tokens-note">
                  {t.requestTokens}
                </ExternalLink>
              </Button>
            </div>
            <p id="try-test-tokens-note" className="mt-3 text-sm text-muted-foreground">
              {t.tokensNote}
            </p>
          </Reveal>
        </div>

        <Reveal delay={120} className="min-w-0 lg:sticky lg:top-24">
          <div className="glow-primary rounded-2xl border border-border bg-background/70 p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-mono text-xs text-muted-foreground">{card.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{card.subtitle}</p>
              </div>
              <GatewayStatusBadge label={card.title} className="justify-end pt-0.5" />
            </div>
            {card.rows ? (
              <ul aria-label={card.pricesSr} className="divide-y divide-border border-y border-border">
                {card.rows.map((row) => (
                  <li key={row.toolId} className="flex items-start justify-between gap-4 py-3">
                    <code lang="en" className="min-w-0 pt-0.5 font-mono text-sm text-foreground [overflow-wrap:anywhere]">
                      {row.toolId}
                    </code>
                    <span className="shrink-0 text-right font-mono">
                      <span className={row.listed ? "block text-sm font-semibold text-primary" : "block text-xs text-muted-foreground"}>
                        {row.main}
                      </span>
                      {row.sub && <span className="block text-[11px] text-muted-foreground">{row.sub}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {rich(card.unread, {
                  link: (s) => (
                    <Link href={toolsHref} className={INLINE_LINK}>
                      {s}
                    </Link>
                  ),
                })}
              </p>
            )}
            {card.rows && (
              <Link href={toolsHref} className={`mt-4 ${TEXT_CTA}`}>
                {card.seeChecks}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            )}
            {card.asOf && card.asOfIso && (
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                {rich(card.asOf, {
                  link: (s) => (
                    <ExternalLink href={PUBLIC_TEST_GATEWAY.discoveryUrl} icon={false} className="underline underline-offset-4 hover:text-foreground">
                      {s}
                    </ExternalLink>
                  ),
                  link2: (s) => (
                    <ExternalLink href={pricingUrlOf(PUBLIC_TEST_GATEWAY)} icon={false} className="underline underline-offset-4 hover:text-foreground">
                      {s}
                    </ExternalLink>
                  ),
                })}
              </p>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── 4. For sellers: the old two-column band layout, Feat rows and the offer card ── */
const FEAT_ICONS = [Plug, Tag, Wallet] as const;

export function ForSellers({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.sellers;
  const o = t.offer;
  return (
    <section id={HOME_IDS.sellers} className="scroll-mt-20">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 py-24 lg:grid-cols-2">
        <Reveal className="min-w-0">
          <p className={EYEBROW}>{t.eyebrow}</p>
          <h2 className={H2}>{rich(t.title, { em: gradient })}</h2>
          <p className="mt-5 text-pretty leading-relaxed text-muted-foreground">{t.lead}</p>
          <ul className="mt-7 space-y-5">
            {t.feats.map((feat, i) => (
              <li key={i} className="flex gap-4">
                <IconTile icon={FEAT_ICONS[i] ?? Plug} className="mt-0.5" />
                <div>
                  <h3 className="font-semibold">{feat.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{feat.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120} className="min-w-0">
          <div className="card-lift h-full rounded-2xl border border-border bg-card p-6 sm:p-8">
            <IconTile icon={Handshake} size="lg" />
            <h3 className="mt-5 text-xl font-semibold tracking-tight">{o.title}</h3>
            <p className="mt-3 text-pretty leading-relaxed text-muted-foreground">
              {rich(o.body, {
                link: (s) => (
                  <Link href={localizedHref(lang, "/tools")} className={INLINE_LINK}>
                    {s}
                  </Link>
                ),
              })}
            </p>
            <p className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">{o.fee}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="gap-2">
                <SmartLink href={PARTNER_CONTACT.href}>{o.partner}</SmartLink>
              </Button>
              <Button asChild variant="outline" className="gap-2">
                <Link href={localizedHref(lang, "/sell")}>
                  {o.howSelling}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{o.replyTime}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── 5. FAQ ──────────────────────────────────────────────────────────────── */
export function HomeFaqSection({ view }: { view: HomeView }) {
  const t = view.faq;
  return (
    <Section id={HOME_IDS.faq} eyebrow={t.eyebrow} title={t.title} centered>
      <Reveal>
        <HomeFaq items={t.items} />
      </Reveal>
    </Section>
  );
}

/* ── 6. Closing band ─────────────────────────────────────────────────────── */
export function Closing({ view }: { view: HomeView }) {
  const { lang } = view;
  const t = view.closing;
  return (
    <FinalCta
      title={rich(t.title, { em: gradient })}
      body={t.body}
      actions={
        <>
          <Button asChild size="lg" className="gap-2">
            <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
              {t.setLimits}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="gap-2">
            <ExternalLink href={GITHUB_URL} icon={false}>
              <Github aria-hidden className="h-4 w-4" />
              {t.readCode}
            </ExternalLink>
          </Button>
          <p className="basis-full text-sm text-muted-foreground">
            {rich(t.partnerLine, {
              link: (s) => (
                <SmartLink href={PARTNER_CONTACT.href} className="font-medium text-primary transition-opacity hover:opacity-80">
                  {s}
                </SmartLink>
              ),
            })}
          </p>
        </>
      }
      follow={{ label: t.follow, xLabel: t.xLabel, githubLabel: t.githubLabel, newTab: t.newTab }}
    />
  );
}
