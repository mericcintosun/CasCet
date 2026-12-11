"use client";

import * as React from "react";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { ExternalLink } from "@/components/shared/links";
import { Logo } from "@/components/site/logo";
import { Button } from "@/components/ui/button";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { localizedHref } from "@/lib/i18n/paths";
import { GITHUB_URL, SET_LIMITS_HREF } from "@/lib/site/constants";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { DesktopNav } from "./desktop-nav";
import { ForwardArrow } from "./link-arrows";
import { MobileNav } from "./mobile-nav";
import { ModeToggle } from "./mode-toggle";
import { SearchButton } from "./search-button";
import { GitHubIcon } from "./social-icons";

export interface SiteHeaderStrings {
  nav: CommonDictionary["nav"];
  cta: CommonDictionary["cta"];
  palette: CommonDictionary["palette"];
}

/**
 * Past this many pixels of scroll the header turns to glass with a hairline. The glass is nearly opaque (90% light,
 * 80% dark) so the muted nav text keeps AA contrast over the dark hero video in both themes.
 */
const GLASS_AFTER = 12;

/** True once the page has scrolled past `offset`, from motion's scroll value (no scroll listener of our own). */
function useScrolledPast(offset: number): boolean {
  const { scrollY } = useScroll();
  const [past, setPast] = React.useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setPast(y > offset));
  React.useEffect(() => setPast(window.scrollY > offset), [offset]);
  return past;
}

/**
 * The header of every page (app/[lang]/layout.tsx), 64px high at every scroll position: transparent at the top,
 * glass with a hairline once the page scrolls. Left: the logo and, from lg, the desktop nav. Right: search (⌘K),
 * GitHub (from md), EN/TR, the theme toggle and the main button (short label where space is tight); below lg the
 * menu button opens the Sheet, and on phones the header keeps only the logo, EN/TR and the menu. It also mounts the
 * command palette.
 */
export function SiteHeader({ t }: { t: SiteHeaderStrings }) {
  const { lang } = useI18n();
  const scrolled = useScrolledPast(GLASS_AFTER);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b transition-colors duration-base",
        scrolled
          ? "border-border bg-background/90 backdrop-blur-xl backdrop-saturate-150 dark:bg-background/80"
          : "border-transparent",
      )}
    >
      <div className="site-container flex h-16 items-center gap-2">
        <Link
          href={localizedHref(lang, "/")}
          aria-label={t.nav.homeLabel}
          className="mr-2 shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:mr-6"
        >
          <Logo />
        </Link>

        <DesktopNav t={t} className="hidden lg:flex" />

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <SearchButton className="hidden sm:inline-flex xl:w-44" textClassName="hidden xl:inline" />
          <ExternalLink
            href={GITHUB_URL}
            icon={false}
            aria-label={t.nav.githubLabel}
            className="hidden h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors duration-micro hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
          >
            <GitHubIcon />
          </ExternalLink>
          <LanguageSwitch />
          <ModeToggle className="hidden sm:inline-flex" />
          <Button asChild size="sm" className="group hidden h-9 gap-1.5 px-3.5 font-medium sm:inline-flex">
            <Link href={localizedHref(lang, SET_LIMITS_HREF)}>
              {/* The full label where it fits: from md until the desktop nav appears at lg, and again from xl. */}
              <span className="hidden md:inline lg:hidden xl:inline">{t.cta.setLimits}</span>
              <span className="md:hidden lg:inline xl:hidden">{t.cta.setLimitsShort}</span>
              <ForwardArrow />
            </Link>
          </Button>
          <MobileNav t={t} />
        </div>
      </div>
      <CommandPalette t={t.palette} />
    </header>
  );
}
