"use client";

import * as React from "react";
import Link from "next/link";
import * as m from "motion/react-m";
import { useI18n } from "@/components/i18n/i18n-provider";
import { useRoute } from "@/components/i18n/use-route";
import { ExternalLink } from "@/components/links";
import { LogoMark } from "@/components/site/logo";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { localizedHref } from "@/lib/i18n/paths";
import { DURATION, EASE, SPRING } from "@/lib/motion/tokens";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { DOCS_URL, SET_LIMITS_HREF } from "@/lib/site";
import { PRODUCT_LINKS, SELL_HREF, isCurrentPage } from "@/lib/site-nav";
import { cn } from "@/lib/utils";
import { ForwardArrow, OutArrow, TextWithArrow } from "./link-arrows";

export interface DesktopNavStrings {
  nav: CommonDictionary["nav"];
  cta: CommonDictionary["cta"];
}

interface Pill {
  x: number;
  width: number;
  visible: boolean;
  /** Slide from the previous item; false for the first appearance, which only fades in where it is. */
  slide: boolean;
}

/**
 * One neutral pill behind the top-level items that follows the mouse and the keyboard focus from item to item
 * (position and width; it jumps instead of sliding with reduced motion). Purely visual: aria-hidden, no pointer events.
 */
function useHoverPill() {
  const rootRef = React.useRef<HTMLElement>(null);
  const [pill, setPill] = React.useState<Pill>({ x: 0, width: 0, visible: false, slide: false });
  const show = (el: HTMLElement) => {
    const root = rootRef.current;
    if (!root) return;
    const box = el.getBoundingClientRect();
    const x = box.left - root.getBoundingClientRect().left;
    setPill((prev) => ({ x, width: box.width, visible: true, slide: prev.visible }));
  };
  const hide = () => setPill((prev) => (prev.visible ? { ...prev, visible: false, slide: false } : prev));
  const handlers = {
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => event.pointerType === "mouse" && show(event.currentTarget),
    onFocus: (event: React.FocusEvent<HTMLElement>) => show(event.currentTarget),
  };
  return { rootRef, pill, handlers, hide };
}

/**
 * The header navigation from lg (design-v5.md §9 Chrome): a Product panel (the featured "Set your agent's limits"
 * tile on the stage, then How it works, Limits playground and Paid tools with one line each), Sell your tools and
 * the docs. shadcn NavigationMenu: hover or Enter opens the panel, arrow keys move, Escape closes; the current page
 * carries aria-current="page".
 */
export function DesktopNav({ t, className }: { t: DesktopNavStrings; className?: string }) {
  const { lang } = useI18n();
  const { path } = useRoute();
  const { rootRef, pill, handlers, hide } = useHoverPill();
  const reduce = useReducedMotionAfterMount();
  const slide = pill.slide && !reduce ? SPRING.snappy : { duration: 0 };
  const productCurrent = PRODUCT_LINKS.some((link) => isCurrentPage(link.href, path));

  return (
    <NavigationMenu
      ref={rootRef}
      aria-label={t.nav.label}
      className={className}
      onPointerLeave={hide}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
      }}
    >
      <m.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 -z-10 rounded-md bg-secondary/80"
        initial={false}
        animate={{ x: pill.x, width: pill.width, opacity: pill.visible ? 1 : 0 }}
        transition={{ x: slide, width: slide, opacity: { duration: DURATION.short, ease: EASE.standard } }}
      />
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuTrigger {...handlers} className={cn(productCurrent && "text-foreground")}>
            {t.nav.product}
            {productCurrent && <span aria-hidden className="h-1 w-1 rounded-full bg-primary" />}
          </NavigationMenuTrigger>
          <NavigationMenuContent>
            <div className="grid w-[37rem] grid-cols-[14.5rem_minmax(0,1fr)] gap-2 p-2">
              <NavigationMenuLink asChild>
                <Link
                  href={localizedHref(lang, SET_LIMITS_HREF)}
                  className="dark stage group relative isolate flex min-h-[14rem] flex-col overflow-hidden rounded-xl p-5 outline-none ring-1 ring-inset ring-stage-border focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span aria-hidden className="hairline-grid edge-fade-b absolute inset-0 -z-10 opacity-70" />
                  <span
                    aria-hidden
                    className="absolute -right-12 -top-12 -z-10 h-44 w-44 bg-[radial-gradient(closest-side,hsl(var(--primary)/0.2),transparent)] transition-transform duration-long ease-out-expo motion-safe:group-hover:scale-125"
                  />
                  <span className="h-10 w-10 text-primary transition-transform duration-base ease-out-expo motion-safe:group-hover:-translate-y-0.5">
                    <LogoMark />
                  </span>
                  <span className="mt-auto pt-8">
                    <span className="block text-balance text-[15px] font-semibold leading-snug tracking-tight text-stage-foreground">
                      <TextWithArrow
                        text={t.cta.setLimits}
                        arrow={<ForwardArrow className="ml-1.5 inline-block align-[-3px] text-primary" />}
                      />
                    </span>
                    <span className="mt-1.5 block text-pretty text-[13px] leading-snug text-stage-muted">{t.nav.featured}</span>
                  </span>
                </Link>
              </NavigationMenuLink>
              <ul className="flex flex-col justify-center gap-0.5">
                {PRODUCT_LINKS.map((link) => {
                  const item = t.nav.items[link.key];
                  return (
                    <li key={link.key}>
                      <NavigationMenuLink asChild active={isCurrentPage(link.href, path)}>
                        <Link
                          href={localizedHref(lang, link.href)}
                          className="group/item relative block rounded-lg px-4 py-3 outline-none transition-colors duration-micro hover:bg-secondary/70 focus-visible:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring data-[active]:bg-secondary/50"
                        >
                          <span
                            aria-hidden
                            className="absolute inset-y-3 left-0 w-0.5 origin-top scale-y-0 rounded-full bg-primary transition-transform duration-short ease-out-expo group-hover/item:scale-y-100 group-focus-visible/item:scale-y-100 group-data-[active]/item:scale-y-100"
                          />
                          <span className="block text-sm font-medium text-foreground">{item.title}</span>
                          <span className="mt-0.5 block text-pretty text-[13px] leading-snug text-muted-foreground">{item.body}</span>
                        </Link>
                      </NavigationMenuLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          </NavigationMenuContent>
        </NavigationMenuItem>

        <NavigationMenuItem>
          <NavigationMenuLink asChild active={isCurrentPage(SELL_HREF, path)}>
            <Link href={localizedHref(lang, SELL_HREF)} className={navigationMenuTriggerStyle()} {...handlers}>
              {t.nav.sell}
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>

        <NavigationMenuItem>
          <NavigationMenuLink asChild>
            <ExternalLink href={DOCS_URL} icon={false} className={cn(navigationMenuTriggerStyle(), "gap-1")} {...handlers}>
              {t.nav.docs}
              <OutArrow className="h-3.5 w-3.5" />
            </ExternalLink>
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
