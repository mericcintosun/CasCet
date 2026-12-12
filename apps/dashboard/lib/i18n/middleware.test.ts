import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { config, middleware } from "../../middleware";

const run = (path: string) => middleware(new NextRequest(new URL(path, "https://cascet.vercel.app")));

test("English pages are rewritten to /en inside the server", () => {
  assert.equal(run("/").headers.get("x-middleware-rewrite"), "https://cascet.vercel.app/en");
  assert.equal(run("/connect?preset=public-test").headers.get("x-middleware-rewrite"), "https://cascet.vercel.app/en/connect?preset=public-test");
  assert.equal(run("/connect").status, 200);
});

test("unknown paths get the 404 page of their language with status 404", () => {
  const cases: [string, string][] = [
    ["/nope", "/en/page-not-found"],
    ["/nope?x=1", "/en/page-not-found"],
    ["/trabzon", "/en/page-not-found"],
    ["/de/connect", "/en/page-not-found"],
    ["/page-not-found", "/en/page-not-found"],
    ["/tr/nope", "/tr/page-not-found"],
    ["/tr/a/b/c", "/tr/page-not-found"],
    ["/tr/page-not-found", "/tr/page-not-found"],
  ];
  for (const [path, target] of cases) {
    const res = run(path);
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get("x-middleware-rewrite"), `https://cascet.vercel.app${target}`, path);
  }
});

test("Turkish pages pass through", () => {
  for (const path of ["/tr", "/tr/connect"]) {
    const res = run(path);
    assert.equal(res.headers.get("x-middleware-next"), "1", path);
    assert.equal(res.headers.get("x-middleware-rewrite"), null, path);
  }
});

test("/en addresses answer 308 to the unprefixed URL, query kept", () => {
  const res = run("/en/connect?preset=public-test");
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "https://cascet.vercel.app/connect?preset=public-test");
  assert.equal(run("/en").headers.get("location"), "https://cascet.vercel.app/");
});

test("the matcher skips the API, Next's files, /.well-known and files", () => {
  // Same compilation as the build's .next/server/middleware-manifest.json (path-to-regexp inside a group).
  // The matcher is trusted regex source, so only "/" is escaped, as Next does; this is not escaping input.
  const source = config.matcher[0];
  const re = new RegExp(`^(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/(${source.slice(2, -1).split("/").join("\\/")}))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$`, "i");
  for (const path of ["/", "/connect", "/tr", "/tr/connect", "/sell", "/apiary"]) assert.ok(re.test(path), `${path} should run the middleware`);
  for (const path of ["/api", "/api/status", "/_next/static/chunks/a.js", "/_vercel/insights/script.js", "/.well-known/security.txt", "/og.png", "/logo.png", "/sitemap.xml", "/robots.txt", "/manifest.webmanifest", "/icon.svg", "/media/hero/still-desktop.webp"]) {
    assert.ok(!re.test(path), `${path} should skip the middleware`);
  }
});
