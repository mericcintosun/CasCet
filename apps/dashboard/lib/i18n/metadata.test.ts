import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Metadata } from "next";
import { LANGS } from "./config";
import { getDictionary } from "./dictionaries";
import { SHARE_IMAGES, pageMetadata, rootMetadata } from "./metadata";

/** The share image entries a Metadata object hands to Open Graph and to X. */
function shareImages(meta: Metadata) {
  const og = (meta.openGraph as { images?: { url: string; width?: number; height?: number; alt?: string }[] }).images ?? [];
  const x = (meta.twitter as { images?: { url: string; alt?: string }[] }).images ?? [];
  return { og, x };
}

test("every page shares the image of its own language, with the alt text of that language", () => {
  assert.notEqual(SHARE_IMAGES.en.url, SHARE_IMAGES.tr.url);
  for (const lang of LANGS) {
    const alt = getDictionary(lang).common.meta.shareImageAlt;
    const page = pageMetadata({ lang, path: "/sell", title: "T", description: "D" });
    for (const meta of [rootMetadata(lang), page]) {
      const { og, x } = shareImages(meta);
      assert.deepEqual(og, [{ ...SHARE_IMAGES[lang], alt }], `${lang} openGraph.images`);
      assert.deepEqual(x, [{ url: SHARE_IMAGES[lang].url, alt }], `${lang} twitter.images`);
    }
  }
});

test("each share image is a file in public/ with the size the metadata declares", () => {
  for (const lang of LANGS) {
    const { url, width, height } = SHARE_IMAGES[lang];
    const png = readFileSync(new URL(`../../public${url}`, import.meta.url));
    assert.equal(png.subarray(1, 4).toString("ascii"), "PNG", `${url} is a PNG`);
    // IHDR: width and height are the big-endian words at bytes 16 and 20
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], `${url} size`);
  }
});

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
