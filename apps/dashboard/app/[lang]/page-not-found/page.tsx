import type { Metadata } from "next";
import { NotFoundView } from "@/components/site/not-found-view";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

/**
 * The 404 of each language, prerendered like every page. middleware.ts serves it for every unknown path with
 * status 404 ("/nope" → /en/page-not-found, "/tr/nope" → /tr/page-not-found), so a 404 is real HTML with the
 * page's <html lang>, theme, fonts, header and footer, also without JavaScript. It is never a 200: its own address
 * is not in SITE_ROUTES, so the middleware answers it with 404 too.
 */
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = await readLang(params);
  return { title: getDictionary(lang).common.ui.notFound.title, robots: { index: false, follow: true } };
}

export default function PageNotFound() {
  return <NotFoundView />;
}
