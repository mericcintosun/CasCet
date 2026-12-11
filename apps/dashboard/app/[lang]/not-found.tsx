import type { Metadata } from "next";
import { NotFoundView } from "@/components/i18n/not-found-view";
import { DEFAULT_LANG, isLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

/** Next 15.5 calls a not-found module's generateMetadata with the params of its segment (lib/metadata/resolve-metadata.js). */
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: getDictionary(isLang(lang) ? lang : DEFAULT_LANG).common.ui.notFound.title };
}

/**
 * Safety net for a notFound() call inside app/[lang] (no page calls it today; unknown paths are handled by
 * middleware.ts and page-not-found/). Same view as page-not-found. Note: when notFound() escapes the server render,
 * Next 15.5 answers 404 with its empty "__next_error__" HTML shell and the browser paints this view after
 * JavaScript loads (app-render.js), which is why unknown paths do not rely on it.
 */
export default function NotFound() {
  return <NotFoundView />;
}
