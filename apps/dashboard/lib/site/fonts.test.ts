import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// The home hero must not jump when Geist arrives on a slow first load: the stand-in font has to be as wide as Geist.
test("Geist Sans loads with the width-matched stand-in, not next/font's automatic one", () => {
  const fonts = read("../../app/fonts.ts");
  assert.match(fonts, /adjustFontFallback:\s*false/);
  assert.match(fonts, /fallback:\s*\["Geist Fallback"\]/);
  assert.match(fonts, /variable:\s*"--font-geist-sans"/);

  const layout = read("../../app/[lang]/layout.tsx");
  assert.match(layout, /import \{ GeistSans \} from "\.\.\/fonts";/);
  assert.doesNotMatch(layout, /geist\/font\/sans/);

  const faces = read("../../app/globals.css").match(/@font-face\s*\{[^}]*font-family:\s*"Geist Fallback"[^}]*\}/g) ?? [];
  assert.equal(faces.length, 3, "regular, medium and bold");
  for (const face of faces) {
    assert.match(face, /src:\s*local\(/);
    assert.match(face, /size-adjust:\s*\d+(\.\d+)?%/);
    assert.match(face, /font-weight:\s*\d+ \d+/);
  }
});
