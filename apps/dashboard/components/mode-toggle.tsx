"use client";

import * as React from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

const ORDER = ["light", "dark", "system"] as const;
type Mode = (typeof ORDER)[number];
const ICON = { light: Sun, dark: Moon, system: Monitor };

/** "system (dark)" when the theme follows the system, so the name says what is on screen. */
function describe(mode: Mode, resolved: string | undefined): string {
  return mode === "system" && (resolved === "light" || resolved === "dark") ? `system (${resolved})` : mode;
}

/**
 * Cycles light → dark → system. Its name says the theme and the next one; a
 * polite status line says the new theme after a press. Renders the system
 * theme until mounted, to avoid a hydration mismatch.
 */
export function ModeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const pressed = React.useRef(false);
  React.useEffect(() => setMounted(true), []);

  const current: Mode = mounted && ORDER.includes(theme as Mode) ? (theme as Mode) : "system";
  const resolved = mounted ? resolvedTheme : undefined;
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]!;
  const Icon = ICON[current];

  // Announce only after a press, once the new theme (and what "system" resolves to) is known.
  React.useEffect(() => {
    if (pressed.current) setAnnouncement(`Theme: ${describe(current, resolved)}`);
  }, [current, resolved]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Theme: ${describe(current, resolved)}. Switch to ${next}`}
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
