"use client";

import * as React from "react";
import Link from "next/link";
import * as m from "motion/react-m";
import { Menu } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { useRoute } from "@/components/i18n/use-route";
import { ExternalLink } from "@/components/shared/links";
import { Logo } from "@/components/site/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { localizedHref } from "@/lib/i18n/paths";
import { DURATION, EASE, staggerDelay } from "@/lib/motion/tokens";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { DOCS_URL, GITHUB_URL, SET_LIMITS_HREF } from "@/lib/site/constants";
import { PRODUCT_LINKS, SELL_HREF, isCurrentPage } from "@/lib/site/nav";
import { cn } from "@/lib/utils";
import { ForwardArrow, OutArrow } from "./link-arrows";
import { openCommandPalette } from "./palette-events";
import { SearchButton } from "./search-button";
import { ThemeChoice } from "./theme-choice";

export interface MobileNavStrings {
  nav: CommonDictionary["nav"];
  cta: CommonDictionary["cta"];
}

/** lg in tailwind.config.ts: from here the header shows the desktop nav and the menu closes itself. */
const DESKTOP = "(min-width: 1024px)";

const ROW =
  "group relative flex items-center gap-2 rounded-lg px-3 outline-none transition-colors duration-micro hover:bg-secondary/70 focus-visible:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-secondary";

/** A list row that slides in after the ones above it each time the menu opens; with reduced motion it is simply there. */
function Row({ index, still, children }: { index: number; still: boolean; children: React.ReactNode }) {
  return (
    <m.li
      initial={still ? false : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: DURATION.long, ease: EASE.out, delay: staggerDelay(index, 0.04, 0.05) }}
    >
      {children}
    </m.li>
  );
}

/**
 * The menu below lg (design-v5.md §9 Chrome): a shadcn Sheet from the right that traps focus, closes on Escape, on
 * the overlay and on every link, and gives focus back to the button. It holds the search, the Product links with
 * their one-line summaries, Sell your tools, the docs and GitHub, then the main button and the language and theme
 * controls. Search closes the menu first and opens the palette once focus is back on the button.
 */
export function MobileNav({ t, className }: { t: MobileNavStrings; className?: string }) {
  const { lang, ui } = useI18n();
  const { path } = useRoute();
  const still = useReducedMotionAfterMount();
  const [open, setOpen] = React.useState(false);
  const searchAfterClose = React.useRef(false);
  const close = () => setOpen(false);

  React.useEffect(() => setOpen(false), [path]);
  React.useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia(DESKTOP);
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open]);

  const more = [
    <Link key="sell" href={localizedHref(lang, SELL_HREF)} aria-current={isCurrentPage(SELL_HREF, path) ? "page" : undefined} onClick={close} className={cn(ROW, "h-12 text-[17px] font-medium")}>
      {t.nav.sell}
    </Link>,
    <ExternalLink key="docs" href={DOCS_URL} icon={false} onClick={close} className={cn(ROW, "h-12 text-[17px] font-medium")}>
      {t.nav.docs}
      <OutArrow className="h-4 w-4" />
    </ExternalLink>,
    <ExternalLink key="github" href={GITHUB_URL} icon={false} onClick={close} className={cn(ROW, "h-12 text-[17px] font-medium")}>
      {t.nav.github}
      <OutArrow className="h-4 w-4" />
    </ExternalLink>,
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label={ui.menu.label} className={cn("lg:hidden", className)}>
          <Menu aria-hidden className="h-4 w-4" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        closeLabel={ui.close}
        aria-describedby={undefined}
        className="gap-0 p-0"
        onCloseAutoFocus={() => {
          if (!searchAfterClose.current) return;
          searchAfterClose.current = false;
          requestAnimationFrame(openCommandPalette);
        }}
      >
        <SheetHeader className="h-16 flex-row items-center border-b border-border px-5">
          <SheetTitle className="sr-only">{ui.menu.label}</SheetTitle>
          <Link href={localizedHref(lang, "/")} aria-label={t.nav.homeLabel} onClick={close} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo />
          </Link>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-3 pb-6 pt-4">
          <SearchButton
            long
            className="h-11 w-full px-3"
            onPress={() => {
              searchAfterClose.current = true;
              close();
            }}
          />
          <nav aria-label={t.nav.label} className="mt-6">
            <p className="px-3 pb-1.5 text-[13px] text-muted-foreground">{t.nav.product}</p>
            <ul>
              {PRODUCT_LINKS.map((link, i) => {
                const item = t.nav.items[link.key];
                return (
                  <Row key={link.key} index={i} still={still}>
                    <Link
                      href={localizedHref(lang, link.href)}
                      aria-current={isCurrentPage(link.href, path) ? "page" : undefined}
                      onClick={close}
                      className={cn(ROW, "flex-col items-start gap-0.5 py-2.5")}
                    >
                      <span className="text-[17px] font-medium">{item.title}</span>
                      <span className="text-pretty text-[13px] leading-snug text-muted-foreground">{item.body}</span>
                    </Link>
                  </Row>
                );
              })}
            </ul>
            <ul className="mx-3 mt-3 border-t border-border pt-3 [&>li]:-mx-3">
              {more.map((link, i) => (
                <Row key={link.key} index={PRODUCT_LINKS.length + i} still={still}>
                  {link}
                </Row>
              ))}
            </ul>
          </nav>
        </div>

        <SheetFooter className="gap-4 border-t border-border p-4">
          <Button asChild size="lg" className="group w-full gap-2">
            <Link href={localizedHref(lang, SET_LIMITS_HREF)} onClick={close}>
              {t.cta.setLimits}
              <ForwardArrow />
            </Link>
          </Button>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 text-sm text-muted-foreground">
            <span aria-hidden>{ui.languageSwitch.label}</span>
            <LanguageSwitch full />
            <span aria-hidden>{ui.theme.choice.label}</span>
            <ThemeChoice labels className="w-full" />
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
