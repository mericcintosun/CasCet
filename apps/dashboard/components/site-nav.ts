import { DOCS_URL } from "@/lib/site";
import type { CommonDictionary } from "@/lib/i18n/en/common";

/** Anchor of the home page's "How it works" section (the home page renders <section id={HOW_IT_WORKS_ID}>). */
export const HOW_IT_WORKS_ID = "how-it-works";

export interface SiteNavItem {
  /** The label in common.nav. */
  key: keyof Pick<CommonDictionary["nav"], "howItWorks" | "tools" | "sell" | "docs">;
  /** An English path on this site (localized at render with localizedHref) or another site's URL. */
  href: string;
  /** Another site: opens in a new tab. */
  external?: boolean;
}

/** The header navigation, in order. The mobile menu lists the same items. */
export const SITE_NAV: readonly SiteNavItem[] = [
  { key: "howItWorks", href: `/#${HOW_IT_WORKS_ID}` },
  { key: "tools", href: "/tools" },
  { key: "sell", href: "/sell" },
  { key: "docs", href: DOCS_URL, external: true },
];
