import { test } from "node:test";
import assert from "node:assert/strict";
import { SHARE_IMAGE, pageMetadata } from "./page-metadata";
import { HEADLINE, X_HANDLE } from "./site";

test("a page's share cards carry its own title, description and URL", () => {
  const meta = pageMetadata({ path: "/tools", title: "Paid tools for AI agents", description: "The tools." });
  assert.equal(meta.title, "Paid tools for AI agents");
  assert.equal(meta.description, "The tools.");
  assert.deepEqual(meta.alternates, { canonical: "/tools" });
  assert.deepEqual(meta.openGraph, {
    type: "website",
    url: "/tools",
    siteName: "CasCet",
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

test("an absolute title is used as it is, in the page and in its cards", () => {
  const meta = pageMetadata({ path: "/", title: "CasCet · Agent payments, under control", description: "d", absoluteTitle: true });
  assert.deepEqual(meta.title, { absolute: "CasCet · Agent payments, under control" });
  assert.equal((meta.openGraph as { title?: unknown }).title, "CasCet · Agent payments, under control");
  assert.equal((meta.twitter as { title?: unknown }).title, "CasCet · Agent payments, under control");
});
