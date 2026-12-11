"use client";

import * as React from "react";

/**
 * Calls `onTarget(id)` whenever the address points at one of `ids`: when the page opens at that anchor (/build
 * redirects to /sell#do-it-yourself), on a hash change, and on a click on a same-page link to it. The click
 * matters too: a link to the anchor already in the address fires no hashchange.
 *
 *   useHashTarget(["do-it-yourself"], () => setOpen("setup"));
 */
export function useHashTarget(ids: readonly string[], onTarget: (id: string) => void): void {
  const callback = React.useRef(onTarget);
  callback.current = onTarget;
  const key = ids.join(" ");

  React.useEffect(() => {
    const targets = new Set(key.split(" "));
    const fire = (hash: string) => {
      const id = decodeURIComponent(hash.replace(/^#/, ""));
      if (targets.has(id)) callback.current(id);
    };
    const onHash = () => fire(window.location.hash);
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href*='#']") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin === window.location.origin && url.pathname === window.location.pathname) fire(url.hash);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, [key]);
}
