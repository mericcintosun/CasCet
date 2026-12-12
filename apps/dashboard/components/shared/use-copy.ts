"use client";

import * as React from "react";

export type CopyState = "idle" | "copied" | "failed";

/** Writes text to the clipboard: "copied" for a moment, "failed" while the browser blocks it. */
export function useCopy(resetMs = 1800) {
  const [state, setState] = React.useState<CopyState>("idle");
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = React.useCallback(
    async (text: string) => {
      window.clearTimeout(timer.current);
      try {
        await navigator.clipboard.writeText(text);
        setState("copied");
        timer.current = window.setTimeout(() => setState("idle"), resetMs);
      } catch {
        // Clipboard blocked (permissions, an insecure origin): the text can still be selected by hand.
        setState("failed");
      }
    },
    [resetMs],
  );

  return { state, copy };
}
