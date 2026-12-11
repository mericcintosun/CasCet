"use client";

import * as React from "react";

/** Whether a media query matches right now; false on the server and in a browser without matchMedia. */
export const matchesMedia = (query: string): boolean => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;

/**
 * A media query as React state that follows live changes (an OS reduced-motion switch, a phone turning sideways).
 * It reads false on the server and during hydration, so an effect that must act on the first client frame should
 * read matchesMedia(query) itself and use this value only to re-run when the answer changes.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia?.(query);
      mq?.addEventListener("change", onChange);
      return () => mq?.removeEventListener("change", onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(subscribe, () => matchesMedia(query), () => false);
}
