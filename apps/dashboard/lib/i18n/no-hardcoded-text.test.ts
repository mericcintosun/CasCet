import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Heuristic guard for "every user-visible string comes from a dictionary": JSX text and the text props a
 * reader or a screen reader meets (aria-label, title, alt, placeholder) must not be English typed into a
 * component. Words that are the same in every language (product names, codes) are allowed; a reviewed
 * exception carries `// i18n-ignore` on its line.
 *
 * CHECKED lists what the new site renders. components/site is the shared old-look kit and components/pages/<page>
 * holds each page's own components, so a new page component is checked without editing this list. An older
 * component a page keeps using in place can still be added here (the old components no page renders are not checked).
 */
const root = new URL("../..", import.meta.url).pathname;
const CHECKED = [
  "app",
  "components/i18n",
  "components/site-header.tsx",
  "components/site-footer.tsx",
  "components/mobile-menu.tsx",
  "components/mode-toggle.tsx",
  "components/links.tsx",
  "components/copy-button.tsx",
  "components/site",
  "components/pages",
  "components/motion",
  "components/shared",
];
const ALLOWED = new Set(["CasCet", "GitHub", "npm", "MCP", "x402", "Casper", "CX402", "WCSPR", "EN", "TR", "404", "500", "ms", "UTC", "·", "→", "←", "✓", "✗", "$", "≈"]);
const SKIP_DIRS = new Set(["node_modules", "ui", "api"]); // components/ui: shadcn primitives; app/api: JSON only

function files(path: string): string[] {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return path.endsWith(".tsx") ? [path] : [];
  return readdirSync(path).flatMap((name) => (SKIP_DIRS.has(name) || name.startsWith(".") ? [] : files(join(path, name))));
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
/** A word every language writes the same way: a product name, a code, an env var, a version, a number. */
const neutral = (word: string) => {
  const w = word.replace(/^[("'`]+|[)"'`.,:;!?]+$/g, "");
  return ALLOWED.has(w) || !/\p{L}{2,}/u.test(w) || /^[A-Z0-9_]+$/.test(w) || /[_/@]|\d\.\d/.test(w);
};
const isAllowed = (text: string) => words(text).every(neutral);

test("the shell and the pages type no user-visible English: they read it from lib/i18n", () => {
  const offenders: string[] = [];
  for (const file of CHECKED.flatMap((path) => files(join(root, path)))) {
    // Comments never reach the page; a line marked i18n-ignore is a reviewed exception.
    const source = readFileSync(file, "utf8")
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
      .replace(/^\s*(\/\/|\*|\/\*).*$/gm, "")
      .replace(/^.*i18n-ignore.*$/gm, "");
    // JSX text between tags: >Some words<
    for (const [, text] of source.matchAll(/>\s*([^<>{}=;]*\p{L}[^<>{}=;]*?)\s*</gu)) {
      if (!isAllowed(text)) offenders.push(`${relative(root, file)}: "${text.trim()}"`);
    }
    // Text props with a string literal.
    for (const [, prop, text] of source.matchAll(/\b(aria-label|title|alt|placeholder)="([^"]*\p{L}[^"]*)"/gu)) {
      if (!isAllowed(text)) offenders.push(`${relative(root, file)}: ${prop}="${text}"`);
    }
  }
  assert.deepEqual(offenders, []);
});
