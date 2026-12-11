"use client";

import * as React from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "next-themes";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";

const ORDER = ["light", "dark", "system"] as const;
type Mode = (typeof ORDER)[number];
const ICON = { light: Sun, dark: Moon, system: Monitor };

/**
 * Cycles light → dark → system. Its name says the theme and the next one; a
 * polite status line says the new theme after a press. Renders the system
 * theme until mounted, to avoid a hydration mismatch. Strings: common.ui.theme.
 */
export function ModeToggle() {
  const { ui } = useI18n();
  const t = ui.theme;
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const pressed = React.useRef(false);
  React.useEffect(() => setMounted(true), []);

  const current: Mode = mounted && ORDER.includes(theme as Mode) ? (theme as Mode) : "system";
  const resolved = mounted ? resolvedTheme : undefined;
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]!;
  const Icon = ICON[current];

  /** "system (dark)" when the theme follows the system, so the name says what is on screen. */
  const describe = React.useCallback(
    (mode: Mode, shown: string | undefined) =>
      mode === "system" && (shown === "light" || shown === "dark") ? format(t.systemResolved, { resolved: t[shown] }) : t[mode],
    [t],
  );

  // Announce only after a press, once the new theme (and what "system" resolves to) is known.
  React.useEffect(() => {
    if (pressed.current) setAnnouncement(format(t.announce, { current: describe(current, resolved) }));
  }, [current, resolved, describe, t]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={format(t.label, { current: describe(current, resolved), next: t[next] })}
        onClick={() => {
          pressed.current = true;
          setTheme(next);
        }}
      >
        <Icon aria-hidden className="h-4 w-4" />
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
