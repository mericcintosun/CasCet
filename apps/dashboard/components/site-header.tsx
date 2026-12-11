"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Github } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { useRoute } from "@/components/i18n/use-route";
import { ExternalLink } from "@/components/links";
import { Logo } from "@/components/logo";
import { MobileMenuButton, MobileMenuItem, MobileMenuPanel, useMobileMenu } from "@/components/mobile-menu";
import { ModeToggle } from "@/components/mode-toggle";
import { SITE_NAV, type SiteNavItem } from "@/components/site-nav";
import { Button } from "@/components/ui/button";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { localizedHref } from "@/lib/i18n/paths";
import { GITHUB_URL, SET_LIMITS_HREF } from "@/lib/site";
import { cn } from "@/lib/utils";

export interface SiteHeaderStrings {
  nav: CommonDictionary["nav"];
  cta: CommonDictionary["cta"];
}

/**
 * The one header of the site (app/[lang]/layout.tsx), in the old marketing look: transparent at the top,
 * blurred glass with a hairline after 12px of scroll. Logo (home), the short nav from lg, then GitHub,
 * the EN/TR switch, the theme toggle and the lime "Set your agent's limits" button.
 * Below lg the nav folds into the disclosure menu (same items, GitHub below sm, the language switch as a
 * full row). Below sm the header row keeps the logo, the theme toggle, the short button and the menu.
 */
export function SiteHeader({ t }: { t: SiteHeaderStrings }) {
  const { lang } = useI18n();
  const { path } = useRoute();
  const menu = useMobileMenu("lg");
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isCurrent = (item: SiteNavItem) => !item.external && item.href === path;

  const navLink = (item: SiteNavItem, className?: string) => {
    const label = t.nav[item.key];
    if (item.external) {
      return (
        <ExternalLink key={item.key} href={item.href} className={className}>
          {label}
        </ExternalLink>
      );
    }
    const current = isCurrent(item);
    return (
      <Link key={item.key} href={localizedHref(lang, item.href)} aria-current={current ? "page" : undefined} className={className}>
        {label}
      </Link>
    );
  };

  return (
    <header
      className={cn(
        "sticky top-0 z-30 transition-colors duration-300",
        scrolled || menu.open ? "glass border-b border-border" : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href={localizedHref(lang, "/")} aria-label={t.nav.homeLabel} className="shrink-0 rounded-md">
          <Logo />
        </Link>

        <nav aria-label={t.nav.label} className="hidden items-center gap-1 lg:flex">
          {SITE_NAV.map((item) =>
            navLink(
              item,
              cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                isCurrent(item) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
              ),
            ),
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ExternalLink
            href={GITHUB_URL}
            icon={false}
            aria-label={t.nav.githubLabel}
            className="hidden h-9 w-9 justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-flex"
          >
            <Github aria-hidden className="h-[18px] w-[18px]" />
          </ExternalLink>
          <LanguageSwitch />
          <ModeToggle />
          {/* Below sm the header keeps the EN/TR switch; the main button moves into the menu. */}
          <Button asChild size="sm" className="hidden gap-1 font-medium sm:inline-flex">
            <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
              {/* Full label where it fits: from sm until the inline nav appears at lg, and again from xl. */}
              <span className="sm:hidden lg:inline xl:hidden">{t.cta.setLimitsShort}</span>
              <span className="hidden sm:inline lg:hidden xl:inline">{t.cta.setLimits}</span>
              <ArrowUpRight aria-hidden className="hidden h-4 w-4 sm:block" />
            </Link>
          </Button>
          <MobileMenuButton menu={menu} />
        </div>
      </div>

      <MobileMenuPanel menu={menu} label={t.nav.label}>
        {SITE_NAV.map((item) => (
          <MobileMenuItem key={item.key} menu={menu} active={isCurrent(item)}>
            {navLink(item)}
          </MobileMenuItem>
        ))}
        <MobileMenuItem menu={menu}>
          <ExternalLink href={GITHUB_URL} className="sm:hidden">
            {t.nav.github}
          </ExternalLink>
        </MobileMenuItem>
        <Button asChild className="mt-2 w-full gap-1 font-medium sm:hidden" onClick={() => menu.setOpen(false)}>
          <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
            {t.cta.setLimits}
            <ArrowUpRight aria-hidden className="h-4 w-4" />
          </Link>
        </Button>
        <LanguageSwitch full className="mt-2 sm:hidden" />
      </MobileMenuPanel>
    </header>
  );
}
