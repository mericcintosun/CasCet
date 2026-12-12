import { SITE_ROUTES } from "../site/constants";
import { DEFAULT_LANG, LANGS, isLang, type Lang } from "./config";

/**
 * Paths that never carry a language: the JSON API, Next's files, /.well-known
 * and any file ("/og.png", "/sitemap.xml"). middleware.ts skips the same set.
 */
export function isLanguageNeutralPath(path: string): boolean {
  return (
    path === "/api" ||
    path.startsWith("/api/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/_vercel/") ||
    path.startsWith("/.well-known/") ||
    /\.[^/]*$/.test(path)
  );
}

/** "/tr/connect" → { lang: "tr", path: "/connect" }. "/en/connect" (the internal rewrite target) and "/connect" → English. */
export function stripLang(pathname: string): { lang: Lang; path: string } {
  const [, first = "", ...rest] = pathname.split("/");
  if (isLang(first)) return { lang: first, path: `/${rest.join("/")}` };
  return { lang: DEFAULT_LANG, path: pathname || "/" };
}

/**
 * Where every unknown page is served from: middleware.ts rewrites "/nope" to "/en/page-not-found" and
 * "/tr/nope" to "/tr/page-not-found" with status 404 (a prerendered page, so the 404 is real HTML).
 */
export const NOT_FOUND_PATH = "/page-not-found";
const PAGE_PATHS: ReadonlySet<string> = new Set(SITE_ROUTES);

/** True for the pages of lib/site/constants.ts SITE_ROUTES ("/", "/connect"…), the only paths that are not a 404. */
export function isPagePath(path: string): boolean {
  return PAGE_PATHS.has(path);
}

/**
 * The page a URL shows, identical on the server and in the browser: "/tr/connect" and "/en/connect" give
 * { lang, path: "/connect" }; any unknown path gives path NOT_FOUND_PATH, so "/tr/nope" in the browser and the
 * prerendered "/tr/page-not-found" agree and the 404 hydrates without a mismatch.
 */
export function routeOf(pathname: string): { lang: Lang; path: string } {
  const { lang, path } = stripLang(pathname);
  return { lang, path: isPagePath(path) ? path : NOT_FOUND_PATH };
}

/**
 * A link on this site in `lang`: localizedHref("tr", "/connect?preset=public-test") → "/tr/connect?preset=public-test",
 * localizedHref("tr", "/") → "/tr", localizedHref("tr", "/sell#apply") → "/tr/sell#apply". English paths stay as they are.
 * Other sites, mailto:, in-page "#…" and language-neutral paths are returned unchanged.
 */
export function localizedHref(lang: Lang, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const tail = cut === -1 ? "" : href.slice(cut);
  if (isLanguageNeutralPath(path)) return href;
  const bare = stripLang(path).path;
  if (lang === DEFAULT_LANG) return `${bare}${tail}`;
  return `${bare === "/" ? `/${lang}` : `/${lang}${bare}`}${tail}`;
}

/** hreflang alternates of one page, for metadata (relative, resolved by metadataBase) or the sitemap (absolute with `origin`). */
export function languageAlternates(path: string, origin = ""): Record<Lang | "x-default", string> {
  const url = (lang: Lang) => {
    const href = localizedHref(lang, path);
    return origin && href === "/" ? origin : `${origin}${href}`;
  };
  const entries = Object.fromEntries(LANGS.map((lang) => [lang, url(lang)])) as Record<Lang, string>;
  return { ...entries, "x-default": url(DEFAULT_LANG) };
}
