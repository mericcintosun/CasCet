import { test } from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { FAQ_IDS, HOME_IDS } from "../home/view";
import { getDictionary } from "../i18n/dictionaries";
import { LANGS } from "../i18n/config";
import { APPLY_ID, DIY_ID } from "../sell/content";
import { SITE_ROUTES, SITE_URL } from "./constants";
import {
  ELSEWHERE_LINKS,
  FAQ_SECTION_ID,
  HOW_IT_WORKS_ID,
  LIMITS_ID,
  PAGE_SECTIONS,
  PALETTE_PAGES,
  PRODUCT_LINKS,
  SELL_HREF,
  hostOf,
  isCurrentPage,
  pagePath,
  sectionsOf,
} from "./nav";

const routes: readonly string[] = SITE_ROUTES;
const idsOf = (route: keyof typeof PAGE_SECTIONS) => PAGE_SECTIONS[route].map((s) => s.id);

test("every internal link of the chrome points at a page of SITE_ROUTES", () => {
  for (const link of [...PRODUCT_LINKS, ...PALETTE_PAGES, { key: "sell", href: SELL_HREF }]) {
    assert.ok(link.href.startsWith("/"), link.href);
    assert.ok(routes.includes(new URL(link.href, SITE_URL).pathname), link.href);
  }
  assert.deepEqual(
    PALETTE_PAGES.map((p) => pagePath(p.href)),
    [...SITE_ROUTES],
    "the palette lists every page, in the order of SITE_ROUTES",
  );
});

test("the Product links reach the two home sections and the paid tools page", () => {
  assert.deepEqual(
    PRODUCT_LINKS.map((l) => l.href),
    ["/#how-it-works", "/#limits", "/tools"],
  );
});

test("the palette's sections are the ids the pages render (anchors from the site's link contract)", () => {
  assert.deepEqual(Object.keys(PAGE_SECTIONS).sort(), [...SITE_ROUTES].sort());
  // Home: lib/home/view.ts owns the ids of its sections.
  assert.equal(HOW_IT_WORKS_ID, "how-it-works");
  assert.equal(LIMITS_ID, HOME_IDS.limits);
  assert.equal(FAQ_SECTION_ID, HOME_IDS.faq);
  // In the order the page renders them: the closing band ("try it") comes last.
  assert.deepEqual(idsOf("/"), [HOW_IT_WORKS_ID, HOME_IDS.limits, HOME_IDS.sellers, HOME_IDS.faq, HOME_IDS.tryIt]);
  // The anchors that README, docs and redirects link to (next.config.mjs, design-v5.md §10).
  assert.ok(idsOf("/tools").includes(PUBLIC_TEST_GATEWAY.id) && PUBLIC_TEST_GATEWAY.id === "public-test-gateway");
  assert.deepEqual(idsOf("/tools"), ["testnet", "public-test-gateway", "mainnet"]);
  assert.ok(idsOf("/sell").includes(APPLY_ID) && idsOf("/sell").includes(DIY_ID));
  assert.deepEqual(idsOf("/connect"), ["setup"]);
  for (const route of SITE_ROUTES) {
    assert.equal(new Set(idsOf(route)).size, idsOf(route).length, `${route}: ids are unique`);
  }
  // A FAQ answer is an element of its own (#faq-pay-with), found by the palette inside the FAQ section.
  for (const id of Object.values(FAQ_IDS)) assert.ok(!idsOf("/").includes(id), id);
});

test("every key of the chrome has its label in every language", () => {
  for (const lang of LANGS) {
    const { nav, palette } = getDictionary(lang).common;
    for (const link of PRODUCT_LINKS) assert.ok(nav.items[link.key].title && nav.items[link.key].body, `${lang} nav.items.${link.key}`);
    for (const link of PALETTE_PAGES) assert.ok(palette.pages[link.key], `${lang} palette.pages.${link.key}`);
    for (const route of SITE_ROUTES) for (const s of PAGE_SECTIONS[route]) assert.ok(palette.sections[s.key], `${lang} palette.sections.${s.key}`);
    for (const link of ELSEWHERE_LINKS) assert.ok(palette.elsewhere[link.key], `${lang} palette.elsewhere.${link.key}`);
  }
});

test("other sites are https and named by their host", () => {
  for (const link of ELSEWHERE_LINKS) assert.equal(new URL(link.href).protocol, "https:", link.href);
  assert.deepEqual(
    ELSEWHERE_LINKS.map((l) => hostOf(l.href)),
    ["github.com", "github.com", "x.com"],
  );
});

test("pagePath and isCurrentPage: a page is current, a link to one of its sections is not", () => {
  assert.equal(pagePath("/#limits"), "/");
  assert.equal(pagePath("/connect?preset=public-test"), "/connect");
  assert.equal(pagePath("/tools"), "/tools");
  assert.ok(isCurrentPage("/connect?preset=public-test", "/connect"));
  assert.ok(isCurrentPage("/", "/"));
  assert.ok(!isCurrentPage("/#how-it-works", "/"));
  assert.ok(!isCurrentPage("/tools", "/sell"));
});

test("sectionsOf gives nothing for the 404 page or an unknown path", () => {
  assert.deepEqual(sectionsOf("/page-not-found"), []);
  assert.deepEqual(sectionsOf("/nope"), []);
  assert.equal(sectionsOf("/tools").length, 3);
});
