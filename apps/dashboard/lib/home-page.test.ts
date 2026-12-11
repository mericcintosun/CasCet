import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { PRICES_REVALIDATE_SECONDS } from "./gateway-prices";
import { BANNED_PHRASES } from "./site";

/**
 * Checks on the source of the homepage: app/page.tsx and every file of
 * components/landing/ it imports, directly or through another landing file.
 */
const APP = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, APP), "utf8");

function homepageSources(): { path: string; text: string }[] {
  const out = new Map<string, string>();
  const queue = ["app/page.tsx"];
  while (queue.length > 0) {
    const path = queue.shift()!;
    if (out.has(path)) continue;
    const text = read(path);
    out.set(path, text);
    for (const match of text.matchAll(/from "@\/components\/landing\/([a-z0-9-]+)"/g)) queue.push(`components/landing/${match[1]}.tsx`);
  }
  return [...out].map(([path, text]) => ({ path, text }));
}

const SOURCES = homepageSources();
const textOf = (path: string) => SOURCES.find((s) => s.path === path)?.text ?? "";
/** The source without comments, for checks on the markup ("//" after ":" is a URL, not a comment). */
const markupOf = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** "five minutes" and the like: printed only after a timed run on a clean machine (B14). "15 minutes" is fine. */
const TIMED_CLAIM = /\b(five|5)[ -]minutes?\b/i;

test("the homepage is the page and seven landing sections", () => {
  assert.ok(SOURCES.length >= 8, SOURCES.map((s) => s.path).join(", "));
  const sections = SOURCES.filter((s) => /<section\s/.test(markupOf(s.text)));
  assert.equal(sections.length, 7, sections.map((s) => s.path).join(", "));
  for (const { path, text } of sections) {
    // A named landmark, with its heading: the hero's h1, or an h2 (SectionHeading renders one).
    assert.match(markupOf(text), /<section[^>]*aria-labelledby=/, path);
    assert.ok(/<h1[\s>]|<h2[\s>]|<SectionHeading[\s>]/.test(markupOf(text)), `${path} has no heading`);
  }
});

test("the homepage has one h1, and only the shared layout renders <main>", () => {
  const h1 = SOURCES.reduce((n, { text }) => n + (markupOf(text).match(/<h1[\s>]/g)?.length ?? 0), 0);
  assert.equal(h1, 1);
  for (const { path, text } of SOURCES) assert.ok(!/<main[\s>]/.test(markupOf(text)), `${path} renders a <main>`);
});

test("no homepage source uses a banned phrase or claims a timed run", () => {
  for (const { path, text } of SOURCES) {
    const lower = text.toLowerCase();
    for (const phrase of BANNED_PHRASES) assert.ok(!lower.includes(phrase.toLowerCase()), `${path} contains "${phrase}"`);
    assert.doesNotMatch(text, TIMED_CLAIM, path);
  }
});

test("owner decisions, links and approved lines come from lib/site.ts, never typed into the page", () => {
  const typed = [
    "x.com/",
    "cascet_xyz",
    "/connect?",
    "issues/new",
    "github.com/",
    "npmjs.com",
    "takes no fee",
    "planned for january",
    "still in development",
    "cohort 1",
    "2nd place",
    "become a design partner",
    "we reply within",
    "live on casper testnet",
    "let your ai agent pay",
    "give your agent a budget",
    "agent payments, under control",
  ];
  for (const { path, text } of SOURCES) {
    const lower = text.toLowerCase();
    for (const phrase of typed) assert.ok(!lower.includes(phrase), `${path} types "${phrase}" instead of importing it`);
    // Hashes (tokens, sellers, transactions) live in reviewed data files, not in markup.
    assert.ok(!/[0-9a-f]{64}/i.test(text), `${path} contains a 64-hex value`);
  }
});

test("the page is rebuilt as often as the gateway prices it shows", () => {
  assert.ok(textOf("app/page.tsx").includes(`export const revalidate = ${PRICES_REVALIDATE_SECONDS};`));
});

test("every file in components/landing is part of the homepage", () => {
  const used = new Set(SOURCES.map((s) => s.path));
  for (const name of readdirSync(new URL("components/landing/", APP))) {
    assert.ok(used.has(`components/landing/${name}`), `components/landing/${name} is not used by the homepage`);
  }
});

test("the images other places point at stay in public/", () => {
  // logo.png: the MCP Registry icon (registry/server.json) and the Discord server icon (tools/discord);
  // og.png: the share image of app/layout.tsx and this page; logo.svg: the vector logo.
  for (const kept of ["public/logo.png", "public/logo.svg", "public/og.png"]) {
    assert.ok(existsSync(new URL(kept, APP)), `${kept} is missing`);
  }
});

test("the retired homepage pieces are gone: no video, hero image, scroll reveal or aurora and grain layers", () => {
  for (const { path, text } of SOURCES) {
    for (const piece of ["cinematic", "ScrollVideo", "hero.png", ".mp4", "Reveal", "reveal", "aurora", "grain", "CascadeFlow", "text-gradient"]) {
      assert.ok(!text.includes(piece), `${path} still uses ${piece}`);
    }
  }
});
