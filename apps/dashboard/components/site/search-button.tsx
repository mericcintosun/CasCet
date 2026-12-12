"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Kbd } from "@/components/ui/kbd";
import { ARIA_KEYSHORTCUTS, isApplePlatform, shortcutCap } from "@/lib/site/command-palette";
import { cn } from "@/lib/utils";
import { openCommandPalette } from "./palette-events";

/** "⌘K" on Apple keyboards, "Ctrl K" elsewhere; null until mounted (the platform is only known in the browser). */
export function useShortcutCap(): string | null {
  const [cap, setCap] = React.useState<string | null>(null);
  React.useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    setCap(shortcutCap(isApplePlatform(nav.userAgentData?.platform || nav.platform || "")));
  }, []);
  return cap;
}

export interface SearchButtonProps {
  /** Classes of the visible text: e.g. "hidden xl:inline" keeps only the icon and the key cap below xl. */
  textClassName?: string;
  /** Show the full name ("Search the site") as the text instead of the short one ("Search"). */
  long?: boolean;
  className?: string;
  /** Runs instead of opening the palette right away (the menu closes itself first, then opens it). */
  onPress?: () => void;
}

/**
 * The field-like button that opens the command palette: a search icon, its text and the shortcut's key cap. Its
 * name is common.ui.search.label, which contains the visible text; aria-keyshortcuts announces ⌘K / Ctrl+K and "/".
 * The key cap keeps its width before mount, so nothing shifts when the platform becomes known.
 */
export function SearchButton({ textClassName, long = false, className, onPress }: SearchButtonProps) {
  const { ui } = useI18n();
  const cap = useShortcutCap();
  return (
    <button
      type="button"
      aria-label={ui.search.label}
      aria-keyshortcuts={ARIA_KEYSHORTCUTS}
      onClick={onPress ?? openCommandPalette}
      className={cn(
        "group inline-flex h-9 items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 text-sm text-muted-foreground transition-colors duration-micro hover:border-primary/40 hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-safe:active:scale-[0.98]",
        className,
      )}
    >
      <Search aria-hidden className="h-4 w-4 shrink-0 transition-colors group-hover:text-primary" />
      <span className={cn("pr-4 text-left", textClassName)}>{long ? ui.search.label : ui.search.text}</span>
      {/* No key cap on touch screens, where there is no keyboard to press it on. */}
      <Kbd
        aria-hidden
        className={cn(
          "ml-auto min-w-[2.75rem] transition-opacity duration-short [@media(pointer:coarse)]:hidden",
          cap ? "opacity-100" : "opacity-0",
        )}
      >
        {cap ?? shortcutCap(true)}
      </Kbd>
    </button>
  );
}
