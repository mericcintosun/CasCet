"use client";

import * as React from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { isThemeMode, type ThemeMode } from "@/lib/site/theme";

/** One icon per theme setting, shared by the header toggle, the three-way control and the command palette. */
export const THEME_ICONS: Readonly<Record<ThemeMode, LucideIcon>> = { light: Sun, dark: Moon, system: Monitor };

/**
 * The visitor's theme setting through next-themes, hydration-safe: `mode` and `resolved` are null/undefined on the
 * server and in the first client render (the stored setting is only known in the browser), then the real values.
 */
export function useThemeMode(): {
  mode: ThemeMode | null;
  /** What "system" shows right now: "light" or "dark". */
  resolved: string | undefined;
  setMode: (mode: ThemeMode) => void;
} {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return {
    mode: mounted && isThemeMode(theme) ? theme : null,
    resolved: mounted ? resolvedTheme : undefined,
    setMode: setTheme,
  };
}
