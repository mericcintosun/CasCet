import type { Metadata } from "next";
import { HEADLINE, SITE_URL, X_HANDLE, type SiteRoute } from "./site";

/** The site's languages (the same values as lib/i18n's Lang). English is the default and keeps unprefixed URLs. */
export type PageLang = "en" | "tr";
const PAGE_LANGS: readonly PageLang[] = ["en", "tr"];

/** Open Graph locale of each language. */
export const PAGE_OG_LOCALE: Record<PageLang, string> = { en: "en_US", tr: "tr_TR" };

/** The share image of every page (public/og.png). `alt` is the English default; pages pass their own. */
export const SHARE_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: `CasCet: ${HEADLINE}` } as const;

/** A page's URL in one language: ("tr", "/connect") → "/tr/connect", ("tr", "/") → "/tr"; English stays as it is. */
export function pageHref(lang: PageLang, path: SiteRoute): string {
  if (lang === "en") return path;
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
}

/**
 * hreflang alternates of one page: en, tr and x-default (= en). Relative for metadata (metadataBase
 * resolves them); pass `origin` for absolute URLs (the sitemap has no metadataBase).
 */
export function pageAlternates(path: SiteRoute, origin = ""): Record<PageLang | "x-default", string> {
  const url = (lang: PageLang) => {
    const href = pageHref(lang, path);
    return origin && href === "/" ? origin : `${origin}${href}`;
  };
  return { en: url("en"), tr: url("tr"), "x-default": url("en") };
}

export interface PageMetadataInput {
  /** The page's route in English ("/connect"): with `lang`, its canonical URL and the URL of its share cards. */
  path: SiteRoute;
  /** The page's language; English when left out. */
  lang?: PageLang;
  /** The page's own title; the layout's template adds " · CasCet". */
  title: string;
  description: string;
  /** Use `title` as it is, with no " · CasCet" (the home page's title already names CasCet). */
  absoluteTitle?: boolean;
  /** Alt text of the share image, in the page's language. */
  imageAlt?: string;
}

/**
 * The metadata of one page in one language: title, description, canonical URL,
 * hreflang alternates (en, tr, x-default) and share cards with the same title,
 * description, URL and locale. Next replaces the layout's openGraph and twitter
 * with a page's own and never copies a page's title into them, so a page without
 * this would share as the generic site card.
 */
export function pageMetadata({
  path,
  lang = "en",
  title,
  description,
  absoluteTitle = false,
  imageAlt = SHARE_IMAGE.alt,
}: PageMetadataInput): Metadata {
  const url = pageHref(lang, path);
  const shareTitle = absoluteTitle ? title : `${title} · CasCet`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: pageAlternates(path) },
    openGraph: {
      type: "website",
      url,
      siteName: "CasCet",
      locale: PAGE_OG_LOCALE[lang],
      alternateLocale: PAGE_LANGS.filter((other) => other !== lang).map((other) => PAGE_OG_LOCALE[other]),
      title: shareTitle,
      description,
      images: [{ url: SHARE_IMAGE.url, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      site: X_HANDLE,
      creator: X_HANDLE,
      title: shareTitle,
      description,
      images: [{ url: SHARE_IMAGE.url, alt: imageAlt }],
    },
  };
}

/**
 * Site-wide metadata of one language, for its root layout. No canonical here: every page sets its own.
 * The strings come from that language's dictionary.
 */
export function rootMetadata({
  lang,
  title,
  description,
  shareDescription = description,
}: {
  lang: PageLang;
  title: string;
  description: string;
  shareDescription?: string;
}): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: "CasCet",
    title: { default: title, template: "%s · CasCet" },
    description,
    openGraph: { type: "website", siteName: "CasCet", locale: PAGE_OG_LOCALE[lang], title, description: shareDescription },
    twitter: { card: "summary_large_image", site: X_HANDLE, creator: X_HANDLE, title, description: shareDescription },
  };
}
