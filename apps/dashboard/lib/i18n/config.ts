/**
 * The site's languages. English is the default and keeps unprefixed URLs
 * ("/connect"); every other language lives under its code ("/tr/connect").
 * Plain data with no imports: middleware (edge), server and client code share it.
 */
export const LANGS = ["en", "tr"] as const;
export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = "en";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** Open Graph locale of each language. */
export const OG_LOCALE: Record<Lang, string> = { en: "en_US", tr: "tr_TR" };

/** The switch shows each language by its code and names it in its own language for screen readers. */
export const LANG_LABELS: Record<Lang, { short: string; name: string }> = {
  en: { short: "EN", name: "English" },
  tr: { short: "TR", name: "Türkçe" },
};

/** The language of a page's params ({ lang: string } from app/[lang]). Unknown values fall back to English. */
export async function readLang(params: Promise<{ lang: string }>): Promise<Lang> {
  const { lang } = await params;
  return isLang(lang) ? lang : DEFAULT_LANG;
}
