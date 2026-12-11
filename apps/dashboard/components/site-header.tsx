"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github } from "lucide-react";
import { ExternalLink } from "@/components/links";
import { Logo } from "@/components/logo";
import { MobileMenuButton, MobileMenuItem, MobileMenuPanel, useMobileMenu } from "@/components/mobile-menu";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { GITHUB_URL, NAV_ITEMS, SET_LIMITS_HREF, SET_LIMITS_LABEL, SET_LIMITS_SHORT_LABEL, type NavItem } from "@/lib/site";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * The one header of the site, rendered on every page by app/layout.tsx: the
 * logo (home), the three nav items, the "Set your agent's limits" button,
 * GitHub and the light/dark/system toggle. Below `md` the nav folds into the
 * disclosure menu of components/mobile-menu.tsx, which lists the same items;
 * below `sm` the GitHub icon moves into that menu too.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const menu = useMobileMenu("md");
  const isCurrent = (item: NavItem) => !item.external && (pathname === item.href || pathname.startsWith(`${item.href}/`));

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" aria-label="CasCet home" className={cn("shrink-0 rounded-md", FOCUS_RING)}>
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const current = isCurrent(item);
              const className = cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                FOCUS_RING,
                current ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
              );
              return item.external ? (
                <ExternalLink key={item.href} href={item.href} className={className}>
                  {item.label}
                </ExternalLink>
              ) : (
                <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined} className={className}>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Button asChild className="px-3 sm:px-4">
            <Link href={SET_LIMITS_HREF}>
              <span className="min-[400px]:hidden">{SET_LIMITS_SHORT_LABEL}</span>
              <span className="hidden min-[400px]:inline">{SET_LIMITS_LABEL}</span>
            </Link>
          </Button>
          <ExternalLink
            href={GITHUB_URL}
            icon={false}
            aria-label="CasCet on GitHub (opens in a new tab)"
            className={cn(
              "hidden h-9 w-9 justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-flex",
              FOCUS_RING,
            )}
          >
            <Github className="h-[18px] w-[18px]" aria-hidden />
          </ExternalLink>
          <ModeToggle />
          <MobileMenuButton menu={menu} />
        </div>
      </div>

      <MobileMenuPanel menu={menu} label="Main">
        {NAV_ITEMS.map((item) => {
          const current = isCurrent(item);
          return (
            <MobileMenuItem key={item.href} menu={menu} active={current}>
              {item.external ? (
                <ExternalLink href={item.href}>{item.label}</ExternalLink>
              ) : (
                <Link href={item.href} aria-current={current ? "page" : undefined}>
                  {item.label}
                </Link>
              )}
            </MobileMenuItem>
          );
        })}
        <MobileMenuItem menu={menu}>
          <ExternalLink href={GITHUB_URL} className="sm:hidden">
            GitHub
          </ExternalLink>
        </MobileMenuItem>
      </MobileMenuPanel>
    </header>
  );
}
