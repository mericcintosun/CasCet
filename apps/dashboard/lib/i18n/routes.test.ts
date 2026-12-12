import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { SITE_ROUTES } from "../site/constants";
import { NOT_FOUND_PATH } from "./paths";

const langDir = join(new URL("../..", import.meta.url).pathname, "app", "[lang]");

/** Every page under app/[lang] as its public path: app/[lang]/page.tsx → "/", app/[lang]/connect/page.tsx → "/connect". */
function pages(dir = langDir): { path: string; file: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) return pages(file);
    if (name !== "page.tsx") return [];
    const segments = relative(langDir, dir).split(sep).filter(Boolean);
    return [{ path: `/${segments.join("/")}`, file }];
  });
}

test("middleware.ts knows every page: app/[lang] pages are exactly SITE_ROUTES plus the 404 page", () => {
  // A page missing from SITE_ROUTES would answer 404; a route without a page would render the 404 page with 200.
  const found = pages().map((page) => page.path).sort();
  assert.deepEqual(found, [...SITE_ROUTES, NOT_FOUND_PATH].sort());
});

test("every page sets dynamicParams = false, so a path that is not a language never renders or fills the cache", () => {
  for (const { file } of pages()) {
    assert.match(readFileSync(file, "utf8"), /^export const dynamicParams = false;$/m, relative(langDir, file));
  }
});
