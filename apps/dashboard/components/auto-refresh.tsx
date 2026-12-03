"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/** Re-renders the current server page every `seconds`, while the tab is visible. Renders nothing. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);
  return null;
}
