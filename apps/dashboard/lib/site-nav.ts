/**
 * Where the site's chrome links to: the header's Product group, the command palette's pages and per-page sections,
 * and the other sites the palette lists. Plain data and pure helpers, no copy: each `key` names a string of the
 * common dictionary (nav.items, palette.pages, palette.sections, palette.elsewhere). Client components may import it.
 * lib/site-nav.test.ts ties every section id to the constant its page renders, so a renamed anchor fails a test.
 */
import type { CommonDictionary } from "./i18n/en/common";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { DOCS_URL, GITHUB_URL, NPM_CLI_URL, SET_LIMITS_HREF, X_URL, type SiteRoute } from "./site";

export type ProductKey = keyof CommonDictionary["nav"]["items"];
export type PalettePageKey = keyof CommonDictionary["palette"]["pages"];
export type SectionKey = keyof CommonDictionary["palette"]["sections"];
export type ElsewhereKey = keyof CommonDictionary["palette"]["elsewhere"];

/** A link and the dictionary key of its label. `href` is an English path of this site (localized at render) or a URL. */
export interface SiteLink<K extends string> {
  key: K;
  href: string;
}

/** A section of a page: the dictionary key of its name and the id the page renders on it. */
export interface PageSection {
  key: SectionKey;
  id: string;
}

/** The home page's "How it works" section: the page renders <section id={HOW_IT_WORKS_ID}>. */
export const HOW_IT_WORKS_ID = "how-it-works";
/** The home page's limits playground (lib/home-view.ts HOME_IDS.limits). */
export const LIMITS_ID = "limits";
/** The FAQ section of a page. The palette also lists each answer inside it that carries an id, by its question. */
export const FAQ_SECTION_ID = "faq";

/** The Product group of the header and of the mobile menu, in order: two home sections and the paid tools page. */
export const PRODUCT_LINKS: readonly SiteLink<ProductKey>[] = [
  { key: "howItWorks", href: `/#${HOW_IT_WORKS_ID}` },
  { key: "playground", href: `/#${LIMITS_ID}` },
  { key: "tools", href: "/tools" },
];

/** The sellers' page, the header's second link. */
export const SELL_HREF = "/sell";

/** The command palette's "Go to" group: every page of SITE_ROUTES, the buyer setup with the public test preset. */
export const PALETTE_PAGES: readonly SiteLink<PalettePageKey>[] = [
  { key: "home", href: "/" },
  { key: "connect", href: SET_LIMITS_HREF },
  { key: "tools", href: "/tools" },
  { key: "sell", href: SELL_HREF },
];

/**
 * The sections of each page, in page order, for the palette's "On this page" group. The palette shows only the ids
 * it finds in the page, so a section that is not rendered (yet) never becomes a dead entry.
 */
export const PAGE_SECTIONS: Readonly<Record<SiteRoute, readonly PageSection[]>> = {
  "/": [
    { key: "howItWorks", id: HOW_IT_WORKS_ID },
    { key: "limits", id: LIMITS_ID },
    { key: "tryIt", id: "try-it" },
    { key: "sellers", id: "for-sellers" },
    { key: "faq", id: FAQ_SECTION_ID },
  ],
  "/connect": [{ key: "setup", id: "setup" }],
  "/tools": [
    { key: "testnet", id: "testnet" },
    { key: "publicTestGateway", id: PUBLIC_TEST_GATEWAY.id },
    { key: "mainnet", id: "mainnet" },
  ],
  "/sell": [
    { key: "howSellingWorks", id: "how-selling-works" },
    { key: "apply", id: "apply" },
    { key: "faq", id: FAQ_SECTION_ID },
    { key: "doItYourself", id: "do-it-yourself" },
  ],
};

/** Other sites: the palette's "Elsewhere" group. */
export const ELSEWHERE_LINKS: readonly SiteLink<ElsewhereKey>[] = [
  { key: "docs", href: DOCS_URL },
  { key: "github", href: GITHUB_URL },
  { key: "npm", href: NPM_CLI_URL },
  { key: "x", href: X_URL },
];

/** The page of an internal href: "/#limits" → "/", "/connect?preset=public-test" → "/connect". */
export function pagePath(href: string): string {
  const cut = href.search(/[?#]/);
  return (cut === -1 ? href : href.slice(0, cut)) || "/";
}

/**
 * Is `href` the page at `path` (a route without its language, from useRoute())? A link to a section of a page
 * ("/#limits") is not the page itself, so it never carries aria-current="page".
 */
export function isCurrentPage(href: string, path: string): boolean {
  return !href.includes("#") && pagePath(href) === path;
}

/** The sections the palette may offer on the page at `path`; none on the 404 page. */
export function sectionsOf(path: string): readonly PageSection[] {
  return (PAGE_SECTIONS as Readonly<Record<string, readonly PageSection[]>>)[path] ?? [];
}

/** "https://www.npmjs.com/package/@cascet/cli" → "npmjs.com": the quiet hint next to an external link. */
export function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}
