import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const layout = readFileSync(new URL("../../app/[lang]/layout.tsx", import.meta.url), "utf8");

/**
 * `children` of a layout reaches the browser as a lazy reference. As the direct child of an ordinary element such
 * as <main>, a reference that is still pending makes React suspend inside that element during hydration; React
 * then replays the element with its hydration cursor already moved to the element's first child, fails with
 * error #418 and re-renders the whole page on the client. Measured on the production build with six pages loading
 * at once: about one /sell load in four failed before the keyed Fragment, none in 84 after it. A keyed Fragment
 * gets its own fiber, which suspends instead and claims no DOM node (<body> is safe without it: React handles
 * <html>, <head> and <body> apart).
 */
test("the layout's page slot sits in a keyed Fragment inside <main>, never directly in it", () => {
  assert.match(layout, /<main\b[^>]*>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<Fragment key="page">\{children\}<\/Fragment>\s*<\/main>/);
  assert.doesNotMatch(layout, /<main\b[^>]*>\s*\{children\}/);
  assert.match(layout, /import \{[^}]*\bFragment\b[^}]*\} from "react";/);
});
