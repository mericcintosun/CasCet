import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE_ROUTES } from "../site/constants";
import { NOT_FOUND_PATH, isPagePath, languageAlternates, localizedHref, routeOf, stripLang } from "./paths";

test("localizedHref prefixes Turkish pages and leaves everything else alone", () => {
  assert.equal(localizedHref("tr", "/"), "/tr");
  assert.equal(localizedHref("tr", "/connect?preset=public-test"), "/tr/connect?preset=public-test");
  assert.equal(localizedHref("tr", "/sell#apply"), "/tr/sell#apply");
  assert.equal(localizedHref("tr", "/?x=1"), "/tr?x=1");
  assert.equal(localizedHref("en", "/tr/connect"), "/connect");
  assert.equal(localizedHref("en", "/connect"), "/connect");
  assert.equal(localizedHref("tr", "/tr/tools"), "/tr/tools");
  for (const href of ["/api/status", "/og.png", "/logo.png", "/sitemap.xml", "/_next/static/x.js", "/.well-known/x", "#apply", "https://x.com/cascet_app", "mailto:a@b.c", "//evil.example"]) {
    assert.equal(localizedHref("tr", href), href, href);
  }
});

test("stripLang gives the same route for the internal /en path, the public path and the Turkish path", () => {
  assert.deepEqual(stripLang("/en/connect"), { lang: "en", path: "/connect" });
  assert.deepEqual(stripLang("/connect"), { lang: "en", path: "/connect" });
  assert.deepEqual(stripLang("/tr/connect"), { lang: "tr", path: "/connect" });
  assert.deepEqual(stripLang("/tr"), { lang: "tr", path: "/" });
  assert.deepEqual(stripLang("/en"), { lang: "en", path: "/" });
  assert.deepEqual(stripLang("/"), { lang: "en", path: "/" });
  assert.deepEqual(stripLang("/trabzon"), { lang: "en", path: "/trabzon" });
});

test("hreflang alternates list en, tr and x-default (English)", () => {
  assert.deepEqual(languageAlternates("/connect"), { en: "/connect", tr: "/tr/connect", "x-default": "/connect" });
  assert.deepEqual(languageAlternates("/", "https://cascet.vercel.app"), {
    en: "https://cascet.vercel.app",
    tr: "https://cascet.vercel.app/tr",
    "x-default": "https://cascet.vercel.app",
  });
});

test("routeOf: the pages keep their path, every other path is the 404 page", () => {
  assert.deepEqual(routeOf("/connect"), { lang: "en", path: "/connect" });
  assert.deepEqual(routeOf("/en/connect"), { lang: "en", path: "/connect" });
  assert.deepEqual(routeOf("/tr"), { lang: "tr", path: "/" });
  assert.deepEqual(routeOf("/tr/sell"), { lang: "tr", path: "/sell" });
  assert.deepEqual(routeOf("/tr/nope"), { lang: "tr", path: NOT_FOUND_PATH });
  assert.deepEqual(routeOf("/tr/page-not-found"), { lang: "tr", path: NOT_FOUND_PATH });
  assert.deepEqual(routeOf("/en/page-not-found"), { lang: "en", path: NOT_FOUND_PATH });
  assert.deepEqual(routeOf("/a/b"), { lang: "en", path: NOT_FOUND_PATH });
  for (const route of SITE_ROUTES) assert.ok(isPagePath(route), route);
  assert.equal(isPagePath(NOT_FOUND_PATH), false);
});
