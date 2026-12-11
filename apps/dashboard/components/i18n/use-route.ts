"use client";

import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n/config";
import { routeOf } from "@/lib/i18n/paths";

/**
 * The current page without its language: { lang: "tr", path: "/connect" }, and path "/page-not-found" on a 404.
 * Use it instead of usePathname() for anything rendered. usePathname() is "/en/connect" in the build-time HTML,
 * "/connect" in HTML that ISR regenerates and in the browser, and "/tr/nope" in the browser on a 404 whose HTML was
 * prerendered as "/tr/page-not-found". Rendering it raw is a hydration error (React #418, seen in the prototype on
 * /tools, /sell and the 404 pages). routeOf() gives the same value in every case.
 */
export function useRoute(): { lang: Lang; path: string } {
  return routeOf(usePathname() ?? "/");
}
