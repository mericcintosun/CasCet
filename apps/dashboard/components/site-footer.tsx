import Link from "next/link";
import { Github } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink, SmartLink } from "@/components/links";
import { Logo } from "@/components/logo";
import { SITE_NAV } from "@/components/site-nav";
import { XIcon } from "@/components/social-icons";
import { CLI_VERSION } from "@/lib/connect-config";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import {
  BUILDATHON,
  COHORT,
  DOCS_URL,
  GITHUB_ISSUES_URL,
  GITHUB_URL,
  NPM_CLI_URL,
  PARTNER_CONTACT,
  SECURITY_POLICY_URL,
  SET_LIMITS_HREF,
  TEST_TOKENS_URL,
  X402_MCP_SPEC_URL,
  X_HANDLE,
  X_URL,
  githubReleaseUrl,
} from "@/lib/site";

const LINK = "text-muted-foreground transition-colors hover:text-foreground";
const SOCIAL =
  "flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary";

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h2 className="mb-2.5 font-mono text-xs uppercase tracking-wide text-muted-foreground">{title}</h2>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

/**
 * The footer of every page (app/[lang]/layout.tsx), in the old look: logo with the tagline, a one-line blurb,
 * the status line and the X and GitHub squares; then Product, Developers and Contact; then a mono bottom row
 * with the license and the two credentials. Text from common (footer, facts, cta, ui); links from lib/site.ts.
 */
export function SiteFooter({ lang, t }: { lang: Lang; t: CommonDictionary }) {
  const f = t.footer;
  const credentials = [
    COHORT && { text: t.facts.cohort, href: COHORT.href },
    BUILDATHON && { text: t.facts.buildathon, href: BUILDATHON.href },
  ].filter((c): c is { text: string; href: string } => Boolean(c));
  const xLabel = format(f.contact.x, { handle: X_HANDLE });
  const howItWorks = SITE_NAV.find((item) => item.key === "howItWorks")!.href;

  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-xs">
            <Logo subtitle={t.facts.tagline} />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{f.blurb}</p>
            <p className="mt-3 font-mono text-[11px] leading-relaxed text-muted-foreground">{t.facts.statusLine}</p>
            <ul aria-label={f.socialLabel} className="mt-5 flex items-center gap-2">
              <li>
                <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label={`${xLabel} ${t.ui.newTab}`} className={SOCIAL}>
                  <XIcon />
                </a>
              </li>
              <li>
                <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label={t.nav.githubLabel} className={SOCIAL}>
                  <Github aria-hidden className="h-[18px] w-[18px]" />
                </a>
              </li>
            </ul>
          </div>

          <nav aria-label={f.navLabel} className="grid grid-cols-1 gap-x-12 gap-y-8 text-sm sm:grid-cols-3">
            <FooterCol title={f.product.title}>
              <li>
                <Link href={localizedHref(lang, SET_LIMITS_HREF)} className={LINK}>
                  {t.cta.setLimits}
                </Link>
              </li>
              <li>
                <Link href={localizedHref(lang, howItWorks)} className={LINK}>
                  {f.product.howItWorks}
                </Link>
              </li>
              <li>
                <Link href={localizedHref(lang, "/tools")} className={LINK}>
                  {f.product.tools}
                </Link>
              </li>
              <li>
                <Link href={localizedHref(lang, "/sell")} className={LINK}>
                  {f.product.sell}
                </Link>
              </li>
            </FooterCol>

            <FooterCol title={f.developers.title}>
              <li>
                <ExternalLink href={DOCS_URL} className={LINK}>
                  {f.developers.docs}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={NPM_CLI_URL} className={LINK}>
                  {f.developers.npm}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={X402_MCP_SPEC_URL} className={LINK}>
                  {f.developers.spec}
                </ExternalLink>
              </li>
              <li>
                {/* The release every command on the site pins, not the releases list. */}
                <ExternalLink href={githubReleaseUrl(CLI_VERSION)} className={LINK}>
                  {format(f.developers.releaseNotes, { version: CLI_VERSION })}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={TEST_TOKENS_URL} className={LINK}>
                  {t.facts.requestTestTokens}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={SECURITY_POLICY_URL} className={LINK}>
                  {f.developers.security}
                </ExternalLink>
                <p className="mt-1 text-xs text-muted-foreground">{t.facts.securityLine}</p>
              </li>
            </FooterCol>

            <FooterCol title={f.contact.title}>
              <li>
                <SmartLink href={PARTNER_CONTACT.href} className={LINK}>
                  {t.facts.becomePartner}
                </SmartLink>
                <p className="mt-1 text-xs text-muted-foreground">{t.facts.replyTime}</p>
              </li>
              <li>
                <ExternalLink href={X_URL} className={LINK}>
                  {xLabel}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={GITHUB_ISSUES_URL} className={LINK}>
                  {f.contact.issues}
                </ExternalLink>
              </li>
              <li className="text-xs leading-relaxed text-muted-foreground">
                {rich(f.contact.securityReports, {
                  link: (s) => (
                    <ExternalLink href={SECURITY_POLICY_URL} icon={false} className="underline underline-offset-4 hover:text-foreground">
                      {s}
                    </ExternalLink>
                  ),
                })}
              </li>
            </FooterCol>
          </nav>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 sm:flex-row">
          <p className="font-mono text-xs text-muted-foreground">{f.license}</p>
          {credentials.length > 0 && (
            <ul aria-label={f.credentialsLabel} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              {credentials.map((credential) => (
                <li key={credential.href}>
                  <ExternalLink href={credential.href} icon={false} className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground">
                    {credential.text}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
