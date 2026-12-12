import type { Metadata } from "next";
import { SITE_URL, X_HANDLE, type SiteRoute } from "../site/constants";
import { LANGS, OG_LOCALE, type Lang } from "./config";
import { getDictionary } from "./dictionaries";
import { languageAlternates, localizedHref } from "./paths";

/**
 * The share image of each language, used by every page of that language: the hero headline over the brand's
 * branches render. public/og.png and public/og-tr.png, rendered by scripts/render-og.mjs.
 */
export const SHARE_IMAGES: Record<Lang, { url: string; width: number; height: number }> = {
  en: { url: "/og.png", width: 1200, height: 630 },
  tr: { url: "/og-tr.png", width: 1200, height: 630 },
};

/**
 * Site-wide metadata of one language, for app/[lang]/layout.tsx. No canonical here (L93: inherited by every
 * page, it pointed them all at the home page): each page sets its own with pageMetadata().
 */
export function rootMetadata(lang: Lang): Metadata {
  const t = getDictionary(lang).common.meta;
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: "CasCet",
    title: { default: t.title, template: "%s · CasCet" },
    description: t.description,
    keywords: [
      "x402",
      "MCP",
      "Model Context Protocol",
      "Casper",
      "Casper Network",
      "AI agents",
      "agentic payments",
      "micropayments",
      "spending limits",
      "agent budgets",
      "pay per call",
    ],
    authors: [{ name: "Meriç Cintosun", url: "https://github.com/mericcintosun" }],
    creator: "Meriç Cintosun",
    publisher: "CasCet",
    category: "technology",
    formatDetection: { email: false, telephone: false, address: false },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
    },
    openGraph: {
      type: "website",
      siteName: "CasCet",
      locale: OG_LOCALE[lang],
      title: t.title,
      description: t.shareDescription,
      images: [{ ...SHARE_IMAGES[lang], alt: t.shareImageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      site: X_HANDLE,
      creator: X_HANDLE,
      title: t.title,
      description: t.shareDescription,
      images: [{ url: SHARE_IMAGES[lang].url, alt: t.shareImageAlt }],
    },
  };
}

/**
 * One page in one language: title, description, canonical URL, hreflang alternates (en, tr, x-default = en)
 * and share cards with the same title, URL and locale. `path` is the English route ("/connect"); the page's
 * generateMetadata reads `lang` with readLang(params):
 *
 *   const lang = await readLang(params);
 *   const t = getDictionary(lang).connect.meta;
 *   return pageMetadata({ lang, path: "/connect", title: t.title, description: t.description });
 *
 * `absoluteTitle` skips the " · CasCet" template (the home page title already names CasCet).
 */
export function pageMetadata({
  lang,
  path,
  title,
  description,
  absoluteTitle = false,
}: {
  lang: Lang;
  path: SiteRoute;
  title: string;
  description: string;
  absoluteTitle?: boolean;
}): Metadata {
  const url = localizedHref(lang, path);
  const shareTitle = absoluteTitle ? title : `${title} · CasCet`;
  const alt = getDictionary(lang).common.meta.shareImageAlt;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      url,
      siteName: "CasCet",
      locale: OG_LOCALE[lang],
      alternateLocale: LANGS.filter((other) => other !== lang).map((other) => OG_LOCALE[other]),
      title: shareTitle,
      description,
      images: [{ ...SHARE_IMAGES[lang], alt }],
    },
    twitter: {
      card: "summary_large_image",
      site: X_HANDLE,
      creator: X_HANDLE,
      title: shareTitle,
      description,
      images: [{ url: SHARE_IMAGES[lang].url, alt }],
    },
  };
}
