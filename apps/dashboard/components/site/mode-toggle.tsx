"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import { SPRING } from "@/lib/motion/tokens";
import { nextThemeMode, type ThemeMode } from "@/lib/site/theme";
import { cn } from "@/lib/utils";
import { THEME_ICONS, useThemeMode } from "./theme-mode";

/**
 * The header's theme button: cycles light → dark → system. Its name says the theme and the next one; a polite
 * status line says the new theme after a press. The icon turns over on a press (a spring, instant with reduced
 * motion). Until mounted it shows the system icon, so the server HTML and the first render agree.
 */
export function ModeToggle({ className }: { className?: string }) {
  const { ui } = useI18n();
  const t = ui.theme;
  const { mode, resolved, setMode } = useThemeMode();
  const [announcement, setAnnouncement] = React.useState("");
  const pressed = React.useRef(false);

  const current: ThemeMode = mode ?? "system";
  const next = nextThemeMode(current);
  const Icon = THEME_ICONS[current];

  /** "system (dark)" when the theme follows the system, so the name says what is on screen. */
  const describe = React.useCallback(
    (shown: ThemeMode, seen: string | undefined) =>
      shown === "system" && (seen === "light" || seen === "dark") ? format(t.systemResolved, { resolved: t[seen] }) : t[shown],
    [t],
  );

  // Announce only after a press, once the new theme (and what "system" resolves to) is known.
  React.useEffect(() => {
    if (pressed.current) setAnnouncement(format(t.announce, { current: describe(current, resolved) }));
  }, [current, resolved, describe, t]);

  const icon = <Icon aria-hidden className="h-4 w-4" />;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className={cn("relative overflow-hidden motion-safe:active:scale-95", className)}
        aria-label={format(t.label, { current: describe(current, resolved), next: t[next] })}
        onClick={() => {
          pressed.current = true;
          setMode(next);
        }}
      >
        {mode === null ? (
          icon
        ) : (
          <AnimatePresence initial={false}>
            <m.span
              key={current}
              className="absolute inset-0 flex items-center justify-center"
              initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
              transition={SPRING.snappy}
            >
              {icon}
            </m.span>
          </AnimatePresence>
        )}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
