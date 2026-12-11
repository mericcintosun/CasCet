/**
 * Site-wide constants: the origin, the routes, the navigation and the links
 * that several pages share. Pages read them from here instead of hard-coding
 * them, so one edit changes the whole site. Plain data with no imports, so
 * server and client components can both use this module.
 */

/** Public origin of the site, for metadata, robots.txt and the sitemap. */
export const SITE_URL = "https://cascet.vercel.app";

/** Every page, for the sitemap. */
export const SITE_ROUTES = ["/", "/build", "/connect", "/dashboard", "/explorer", "/playground", "/status", "/withdraw"] as const;

/** Approved tagline (2026-12-03): under the logo in the footer and in the default page title. */
export const TAGLINE = "Agent payments, under control";

/** G6-2 official links (the source repository): default = recommendation, confirm before merge. */
export const GITHUB_URL = "https://github.com/mericcintosun/CasCet";
/** REPO-8 docs index by audience (docs/README.md, created by another PR): default = recommendation, confirm before merge. */
export const DOCS_URL = "https://github.com/mericcintosun/CasCet/blob/main/docs/README.md";

/** Where every "Set your agent's limits" button goes: /connect with the public test gateway filled in (lib/gateways.ts). */
export const SET_LIMITS_HREF = "/connect?preset=public-test";
/** The label of that button; the header shows SET_LIMITS_SHORT_LABEL below 400 px. */
export const SET_LIMITS_LABEL = "Set your agent's limits";
export const SET_LIMITS_SHORT_LABEL = "Set limits";

export interface NavItem {
  label: string;
  href: string;
  /** Another site: opens in a new tab and shows an external-link icon. */
  external?: boolean;
}

/** The header navigation, in order. The mobile menu shows the same items. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Paid tools", href: "/tools" },
  { label: "Sell your tools", href: "/sell" },
  { label: "Docs", href: DOCS_URL, external: true },
];
