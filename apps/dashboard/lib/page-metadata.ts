import type { Metadata } from "next";
import { HEADLINE, X_HANDLE, type SiteRoute } from "./site";

/** The share image of every page (public/og.png). */
export const SHARE_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: `CasCet: ${HEADLINE}` } as const;

export interface PageMetadataInput {
  /** The page's route: its canonical URL and the URL of its share cards. */
  path: SiteRoute;
  /** The page's own title; the layout's template adds " · CasCet". */
  title: string;
  description: string;
  /** Use `title` as it is, with no " · CasCet" (the home page's title already names CasCet). */
  absoluteTitle?: boolean;
}

/**
 * The metadata of one page: title, description, canonical URL, and share
 * cards with the same title, description and URL. Next replaces the layout's
 * openGraph and twitter with a page's own and never copies a page's title into
 * them, so a page without this would share as the generic site card.
 */
export function pageMetadata({ path, title, description, absoluteTitle = false }: PageMetadataInput): Metadata {
  const shareTitle = absoluteTitle ? title : `${title} · CasCet`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: "CasCet", title: shareTitle, description, images: [{ ...SHARE_IMAGE }] },
    twitter: {
      card: "summary_large_image",
      site: X_HANDLE,
      creator: X_HANDLE,
      title: shareTitle,
      description,
      images: [{ url: SHARE_IMAGE.url, alt: SHARE_IMAGE.alt }],
    },
  };
}
