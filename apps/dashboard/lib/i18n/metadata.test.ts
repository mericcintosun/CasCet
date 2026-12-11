import { test } from "node:test";
import assert from "node:assert/strict";
import { pageMetadata, rootMetadata } from "./metadata";

test("pageMetadata gives the canonical URL, hreflang en/tr/x-default and the Open Graph locale of each language", () => {
  const tr = pageMetadata({ lang: "tr", path: "/connect", title: "T", description: "D" });
  assert.deepEqual(tr.alternates, {
    canonical: "/tr/connect",
    languages: { en: "/connect", tr: "/tr/connect", "x-default": "/connect" },
  });
  assert.equal((tr.openGraph as { locale?: string }).locale, "tr_TR");
  assert.deepEqual((tr.openGraph as { alternateLocale?: string[] }).alternateLocale, ["en_US"]);
  assert.equal(tr.title, "T");

  const home = pageMetadata({ lang: "en", path: "/", title: "Home", description: "D", absoluteTitle: true });
  assert.equal(home.alternates?.canonical, "/");
  assert.deepEqual(home.alternates?.languages, { en: "/", tr: "/tr", "x-default": "/" });
  assert.deepEqual(home.title, { absolute: "Home" });
});

test("rootMetadata is localized and sets no site-wide canonical", () => {
  const tr = rootMetadata("tr");
  assert.equal(tr.alternates, undefined);
  assert.equal((tr.openGraph as { locale?: string }).locale, "tr_TR");
  assert.notDeepEqual(tr.title, rootMetadata("en").title);
});
