import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, LANGS, type Lang } from "./lib/i18n/config";
import { NOT_FOUND_PATH, isPagePath } from "./lib/i18n/paths";

/**
 * One page tree (app/[lang]) for every language. English keeps unprefixed URLs: "/connect" is rewritten inside the
 * server to "/en/connect" and the address bar keeps "/connect". "/en/…" is never a public address: it answers 308
 * to the unprefixed URL. Other languages carry their prefix ("/tr/connect" passes through). A path that is not one
 * of lib/site/constants.ts SITE_ROUTES is rewritten to the prerendered 404 page of its language with status 404.
 * next.config.mjs redirects run before this, so the retired routes still answer 308.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const defaultPrefix = `/${DEFAULT_LANG}`;

  if (pathname === defaultPrefix || pathname.startsWith(`${defaultPrefix}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(defaultPrefix.length) || "/";
    return NextResponse.redirect(url, 308);
  }

  const prefixed = LANGS.find((lang) => lang !== DEFAULT_LANG && (pathname === `/${lang}` || pathname.startsWith(`/${lang}/`)));
  const lang: Lang = prefixed ?? DEFAULT_LANG;
  const path = prefixed ? pathname.slice(prefixed.length + 1) || "/" : pathname;

  if (isPagePath(path)) {
    if (prefixed) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = path === "/" ? defaultPrefix : `${defaultPrefix}${path}`;
    return NextResponse.rewrite(url);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${lang}${NOT_FOUND_PATH}`;
  url.search = "";
  return NextResponse.rewrite(url, { status: 404 });
}

export const config = {
  // Pages only. Skipped: the JSON API, Next's files, Vercel's internal paths, /.well-known and every path with a dot
  // (public/* files, sitemap.xml, robots.txt, manifest.webmanifest, icon.svg, apple-icon.png).
  matcher: ["/((?!api(?:/|$)|_next/|_vercel/|\\.well-known/|.*\\..*).*)"],
};
