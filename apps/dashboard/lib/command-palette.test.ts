import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KEY_CAPS,
  buildPalette,
  isApplePlatform,
  isTypingTarget,
  paletteKeyAction,
  shortcutCap,
  type KeyLike,
  type PaletteInput,
  type PaletteItem,
} from "./command-palette";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { LANGS } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { SITE_ROUTES } from "./site";

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });

test("⌘K and Ctrl+K toggle the palette anywhere, even while typing", () => {
  for (const typing of [false, true]) {
    assert.equal(paletteKeyAction(key("k", { metaKey: true }), typing), "toggle");
    assert.equal(paletteKeyAction(key("K", { ctrlKey: true }), typing), "toggle");
  }
  assert.equal(paletteKeyAction(key("k", { metaKey: true, shiftKey: true }), false), null);
  assert.equal(paletteKeyAction(key("k", { ctrlKey: true, altKey: true }), false), null);
  assert.equal(paletteKeyAction(key("k"), false), null);
});

test("/ opens the palette, but not while typing, with a modifier or during an IME composition", () => {
  assert.equal(paletteKeyAction(key("/"), false), "open");
  assert.equal(paletteKeyAction(key("/"), true), null);
  assert.equal(paletteKeyAction(key("/", { ctrlKey: true }), false), null);
  assert.equal(paletteKeyAction(key("/", { isComposing: true }), false), null);
  assert.equal(paletteKeyAction(key("k", { metaKey: true, isComposing: true }), false), null);
});

test("isTypingTarget: text fields, textareas, selects and editable content; not buttons, sliders or checkboxes", () => {
  assert.ok(isTypingTarget({ tagName: "INPUT", type: "text" }));
  assert.ok(isTypingTarget({ tagName: "input" }));
  assert.ok(isTypingTarget({ tagName: "INPUT", type: "search" }));
  assert.ok(isTypingTarget({ tagName: "TEXTAREA" }));
  assert.ok(isTypingTarget({ tagName: "SELECT" }));
  assert.ok(isTypingTarget({ tagName: "DIV", isContentEditable: true }));
  for (const type of ["checkbox", "radio", "range", "button", "submit"]) assert.ok(!isTypingTarget({ tagName: "INPUT", type }), type);
  assert.ok(!isTypingTarget({ tagName: "BUTTON" }));
  assert.ok(!isTypingTarget({ tagName: "BODY" }));
  assert.ok(!isTypingTarget(null));
});

test("the shortcut's key cap follows the keyboard: ⌘K on Apple devices, Ctrl K elsewhere", () => {
  for (const platform of ["MacIntel", "macOS", "iPhone", "iPad"]) assert.ok(isApplePlatform(platform), platform);
  for (const platform of ["Win32", "Windows", "Linux x86_64", "Android", ""]) assert.ok(!isApplePlatform(platform), platform);
  assert.equal(shortcutCap(true), KEY_CAPS.apple);
  assert.equal(shortcutCap(false), KEY_CAPS.other);
});

const input = (over: Partial<PaletteInput> = {}): PaletteInput => ({
  t: getDictionary("en").common.palette,
  lang: "en",
  path: "/",
  theme: "dark",
  present: () => true,
  questions: [],
  ...over,
});
const items = (groups: ReturnType<typeof buildPalette>, key: string): PaletteItem[] => groups.find((g) => g.key === key)?.items ?? [];

test("Go to lists the four pages with their localized paths and marks the current one", () => {
  const groups = buildPalette(input({ path: "/tools" }));
  const pages = items(groups, "pages");
  assert.deepEqual(
    pages.map((p) => [p.label, p.hint, p.kind === "page" && p.current]),
    [
      ["Home", "/", false],
      ["Set your agent's limits", "/connect", false],
      ["Paid tools", "/tools", true],
      ["Sell your tools", "/sell", false],
    ],
  );
  const tr = items(buildPalette(input({ t: getDictionary("tr").common.palette, lang: "tr", path: "/" })), "pages");
  assert.deepEqual(
    tr.map((p) => p.hint),
    ["/tr", "/tr/connect", "/tr/tools", "/tr/sell"],
  );
});

test("On this page shows only the sections the page renders, then its FAQ questions; the 404 page has none", () => {
  const present = (id: string) => id !== "try-it";
  const groups = buildPalette(input({ present, questions: [{ id: "faq-pay-with", label: "What does my agent pay with?" }] }));
  assert.deepEqual(
    items(groups, "sections").map((s) => s.hint),
    ["#how-it-works", "#limits", "#for-sellers", "#faq", "#faq-pay-with"],
  );
  assert.equal(items(groups, "sections").at(-1)?.kind, "question");
  const notFound = buildPalette(input({ path: "/page-not-found" }));
  assert.deepEqual(
    notFound.map((g) => g.key),
    ["pages", "actions", "elsewhere"],
  );
});

test("Actions: the other language named in itself, three themes with the one in use marked, and the MCP URL", () => {
  const actions = items(buildPalette(input({ theme: "light" })), "actions");
  assert.deepEqual(
    actions.map((a) => a.label),
    ["Switch to Türkçe", "Use the light theme", "Use the dark theme", "Follow the system theme", "Copy the test gateway's MCP URL"],
  );
  assert.deepEqual(
    actions.filter((a) => a.kind === "theme" && a.current).map((a) => a.kind === "theme" && a.theme),
    ["light"],
  );
  const copy = actions.find((a) => a.kind === "copy");
  assert.ok(copy && copy.kind === "copy" && copy.text === PUBLIC_TEST_GATEWAY.mcpUrl);
  assert.equal(copy.hint, "cascet.mericcintosun.com/mcp");
  const tr = items(buildPalette(input({ t: getDictionary("tr").common.palette, lang: "tr", theme: null })), "actions");
  assert.equal(tr[0]?.label, "Dili değiştir: English");
  assert.ok(tr.every((a) => !(a.kind === "theme" && a.current)), "no theme is marked before it is known");
});

test("Elsewhere links docs, GitHub, npm and the one X account", () => {
  const elsewhere = items(buildPalette(input()), "elsewhere");
  assert.deepEqual(
    elsewhere.map((e) => e.label),
    ["Docs", "Source code on GitHub", "@cascet/cli on npm", "@cascet_app on X"],
  );
  assert.ok(elsewhere.every((e) => e.kind === "external" && e.href.startsWith("https://")));
});

test("every value is unique on every page and in every language, so cmdk can tell items apart", () => {
  for (const lang of LANGS) {
    for (const path of [...SITE_ROUTES, "/page-not-found"]) {
      const groups = buildPalette(input({ t: getDictionary(lang).common.palette, lang, path, questions: [{ id: "faq-a", label: "A?" }] }));
      const values = groups.flatMap((g) => g.items.map((i) => i.value));
      assert.equal(new Set(values).size, values.length, `${lang} ${path}`);
      assert.ok(groups.every((g) => g.heading.trim() && g.items.every((i) => i.label.trim())));
    }
  }
});
