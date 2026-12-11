import * as React from "react";
import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { ExternalLink, SmartLink } from "@/components/shared/links";
import { Logo } from "@/components/site/logo";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { BUILDATHON, COHORT, DOCS_URL, GITHUB_URL, PARTNER_CONTACT, SET_LIMITS_HREF, X_HANDLE, X_URL } from "@/lib/site/constants";
import { PRODUCT_LINKS, SELL_HREF } from "@/lib/site/nav";
import { OutArrow, TextWithArrow } from "./link-arrows";
import { GitHubIcon, XIcon } from "./social-icons";
import { ThemeChoice } from "./theme-choice";

/**
 * A footer link: muted, with an underline that draws in from the left on hover and focus. Inline (each wrapped line
 * gets its own underline), so a long Turkish label wraps like text and its arrow stays with the last word.
 */
const LINK =
  "group inline rounded-sm bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-[position:0_100%] bg-no-repeat text-muted-foreground box-decoration-clone transition-[color,background-size] duration-base ease-out-expo hover:bg-[length:100%_1px] hover:text-foreground focus-visible:bg-[length:100%_1px] focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
/** On one row (from lg) a hairline leads each credential, so the licence line and the two credentials read as three items. */
const CREDENTIAL =
  "lg:before:mr-4 lg:before:inline-block lg:before:h-3 lg:before:w-px lg:before:bg-border lg:before:align-middle lg:before:content-['']";
const SOCIAL =
  "flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors duration-micro hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const OUT_ARROW = <OutArrow className="ml-1" />;

/** A link to another site: new tab, the screen-reader hint, and an arrow that nudges toward it on hover. */
function Out({ href, text }: { href: string; text: string }) {
  return (
    <ExternalLink href={href} icon={false} className={LINK}>
      <TextWithArrow text={text} arrow={OUT_ARROW} />
    </ExternalLink>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 lg:border-l lg:border-border lg:pl-6">
      <h2 className="text-[13px] font-medium text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3 text-sm">{children}</ul>
    </div>
  );
}

/**
 * The footer of every page (app/[lang]/layout.tsx), on the site grid: the logo, tagline, one line and the two
 * accounts (5 of 12 columns), then two short lists between hairlines: the site's pages, and docs, GitHub, X and the
 * partner offer. A bottom row holds the open-source line, the credentials and the language and theme controls.
 * Text from common; links from lib/site/constants.ts and lib/site/nav.ts.
 */
export function SiteFooter({ lang, t }: { lang: Lang; t: CommonDictionary }) {
  const f = t.footer;
  const credentials = [
    COHORT && { text: t.facts.cohort, href: COHORT.href },
    BUILDATHON && { text: t.facts.buildathon, href: BUILDATHON.href },
  ].filter((c): c is { text: string; href: string } => Boolean(c));
  const xLabel = format(f.x, { handle: X_HANDLE });
  const local = (href: string) => localizedHref(lang, href);

  return (
    <footer className="border-t border-border">
      <div className="site-container">
        <div className="site-grid gap-y-12 py-16 lg:py-20">
          <div className="col-span-4 md:col-span-6 lg:col-span-5 lg:pr-6">
            <Link
              href={local("/")}
              aria-label={t.nav.homeLabel}
              className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Logo subtitle={t.facts.tagline} />
            </Link>
            <p className="mt-5 max-w-[34ch] text-pretty text-sm leading-relaxed text-muted-foreground">{f.blurb}</p>
            <ul aria-label={f.socialLabel} className="mt-6 flex items-center gap-2">
              <li>
                <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label={`${xLabel} ${t.ui.newTab}`} className={SOCIAL}>
                  <XIcon className="h-4 w-4" />
                </a>
              </li>
              <li>
                <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label={t.nav.githubLabel} className={SOCIAL}>
                  <GitHubIcon className="h-4 w-4" />
                </a>
              </li>
            </ul>
          </div>

          <nav aria-label={f.navLabel} className="col-span-4 grid grid-cols-2 gap-x-6 gap-y-10 md:col-span-6 lg:col-span-6 lg:col-start-7">
            <Column title={f.titles.pages}>
              <li>
                <Link href={local(SET_LIMITS_HREF)} className={LINK}>
                  {t.cta.setLimits}
                </Link>
              </li>
              {PRODUCT_LINKS.map((link) => (
                <li key={link.key}>
                  <Link href={local(link.href)} className={LINK}>
                    {t.nav.items[link.key].title}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={local(SELL_HREF)} className={LINK}>
                  {t.nav.sell}
                </Link>
              </li>
            </Column>

            <Column title={f.titles.links}>
              <li>
                <Out href={DOCS_URL} text={t.nav.docs} />
              </li>
              <li>
                <Out href={GITHUB_URL} text={t.nav.github} />
              </li>
              <li>
                <Out href={X_URL} text={xLabel} />
              </li>
              <li>
                <SmartLink href={PARTNER_CONTACT.href} icon={false} className={LINK}>
                  <TextWithArrow text={t.facts.becomePartner} arrow={OUT_ARROW} />
                </SmartLink>
              </li>
            </Column>
          </nav>
        </div>

        <div className="flex flex-col gap-5 border-t border-border py-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-2 text-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 lg:flex-nowrap lg:gap-x-4">
            <p className="text-muted-foreground">{f.license}</p>
            {credentials.length > 0 && (
              <ul aria-label={f.credentialsLabel} className="flex flex-wrap items-center gap-x-5 gap-y-2 lg:flex-nowrap lg:gap-x-4">
                {credentials.map((credential) => (
                  <li key={credential.href} className={CREDENTIAL}>
                    <ExternalLink href={credential.href} icon={false} className={LINK}>
                      {credential.text}
                    </ExternalLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div role="group" aria-label={f.preferencesLabel} className="flex items-center gap-2">
            <LanguageSwitch />
            <ThemeChoice />
          </div>
        </div>
      </div>
    </footer>
  );
}
