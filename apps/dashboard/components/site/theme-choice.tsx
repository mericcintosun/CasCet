"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { THEME_MODES, isThemeMode } from "@/lib/site/theme";
import { cn } from "@/lib/utils";
import { THEME_ICONS, useThemeMode } from "./theme-mode";

/**
 * Light · Dark · System as one segmented control (the mobile menu with `labels`, the footer with icons only). A
 * radio-like ToggleGroup: arrow keys move, the pressed segment is the theme in use, raised and neutral like the
 * current language in LanguageSwitch (lime stays the main button's). Nothing is pressed until mounted.
 * Strings: common.ui.theme.choice.
 */
export function ThemeChoice({ labels = false, className }: { labels?: boolean; className?: string }) {
  const { ui } = useI18n();
  const t = ui.theme.choice;
  const { mode, setMode } = useThemeMode();
  return (
    <ToggleGroup
      type="single"
      size="sm"
      value={mode ?? ""}
      onValueChange={(value) => isThemeMode(value) && setMode(value)}
      aria-label={t.label}
      className={cn("h-9 flex-nowrap gap-0.5", className)}
    >
      {THEME_MODES.map((theme) => {
        const Icon = THEME_ICONS[theme];
        return (
          <ToggleGroupItem
            key={theme}
            value={theme}
            aria-label={labels ? undefined : t[theme]}
            title={labels ? undefined : t[theme]}
            className={cn(
              "h-full data-[state=on]:bg-secondary data-[state=on]:text-foreground data-[state=on]:shadow-[inset_0_0_0_1px_hsl(var(--input))]",
              labels ? "flex-1" : "w-8 px-0",
            )}
          >
            <Icon aria-hidden className="h-3.5 w-3.5" />
            {labels && t[theme]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
