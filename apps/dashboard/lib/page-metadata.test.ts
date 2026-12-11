import { test } from "node:test";
import assert from "node:assert/strict";
import { SHARE_IMAGE, pageAlternates, pageHref, pageMetadata, rootMetadata } from "./page-metadata";
import { HEADLINE, SITE_ROUTES, SITE_URL, X_HANDLE } from "./site";

test("a page's share cards carry its own title, description and URL", () => {
  const meta = pageMetadata({ path: "/tools", title: "Paid tools for AI agents", description: "The tools." });
  assert.equal(meta.title, "Paid tools for AI agents");
  assert.equal(meta.description, "The tools.");
  assert.deepEqual(meta.alternates, {
    canonical: "/tools",
    languages: { en: "/tools", tr: "/tr/tools", "x-default": "/tools" },
  });
  assert.deepEqual(meta.openGraph, {
    type: "website",
    url: "/tools",
    siteName: "CasCet",
    locale: "en_US",
    alternateLocale: ["tr_TR"],
    title: "Paid tools for AI agents · CasCet",
    description: "The tools.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `CasCet: ${HEADLINE}` }],
  });
  assert.deepEqual(meta.twitter, {
    card: "summary_large_image",
    site: X_HANDLE,
    creator: X_HANDLE,
    title: "Paid tools for AI agents · CasCet",
    description: "The tools.",
    images: [{ url: SHARE_IMAGE.url, alt: SHARE_IMAGE.alt }],
  });
});

test("a Turkish page has its /tr canonical, the same alternates, the Turkish locale and its own image text", () => {
  const meta = pageMetadata({ lang: "tr", path: "/connect", title: "Bağlan", description: "d", imageAlt: "CasCet" });
  assert.deepEqual(meta.alternates, {
    canonical: "/tr/connect",
    languages: { en: "/connect", tr: "/tr/connect", "x-default": "/connect" },
  });
  const og = meta.openGraph as { url?: unknown; locale?: unknown; alternateLocale?: unknown; images?: { alt?: unknown }[] };
  assert.equal(og.url, "/tr/connect");
  assert.equal(og.locale, "tr_TR");
  assert.deepEqual(og.alternateLocale, ["en_US"]);
  assert.equal(og.images?.[0]?.alt, "CasCet");
});

test("the home page is / in English and /tr in Turkish, with no trailing slash", () => {
  assert.equal(pageHref("en", "/"), "/");
  assert.equal(pageHref("tr", "/"), "/tr");
  assert.deepEqual(pageAlternates("/"), { en: "/", tr: "/tr", "x-default": "/" });
  assert.deepEqual(pageAlternates("/", SITE_URL), {
    en: SITE_URL,
    tr: `${SITE_URL}/tr`,
    "x-default": SITE_URL,
  });
});

test("every page has an English and a Turkish URL", () => {
  for (const route of SITE_ROUTES) {
    const alternates = pageAlternates(route, SITE_URL);
    assert.equal(new URL(alternates.en).pathname, route);
    assert.match(new URL(alternates.tr).pathname, /^\/tr(\/|$)/);
    assert.equal(alternates["x-default"], alternates.en);
  }
});

test("an absolute title is used as it is, in the page and in its cards", () => {
  const meta = pageMetadata({ path: "/", title: "CasCet · Agent payments, under control", description: "d", absoluteTitle: true });
  assert.deepEqual(meta.title, { absolute: "CasCet · Agent payments, under control" });
  assert.equal((meta.openGraph as { title?: unknown }).title, "CasCet · Agent payments, under control");
  assert.equal((meta.twitter as { title?: unknown }).title, "CasCet · Agent payments, under control");
});

test("the root metadata of a language sets no canonical, and its locale", () => {
  const meta = rootMetadata({ lang: "tr", title: "CasCet", description: "d" });
  assert.equal(meta.alternates, undefined);
  assert.equal((meta.openGraph as { locale?: unknown }).locale, "tr_TR");
  assert.deepEqual(meta.title, { default: "CasCet", template: "%s · CasCet" });
});
