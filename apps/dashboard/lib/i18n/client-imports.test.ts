import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../..", import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" || name.startsWith(".") ? [] : files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

test("client components never import a dictionary: they get their strings as props or from I18nProvider", () => {
  const offenders: string[] = [];
  for (const file of [...files(join(root, "app")), ...files(join(root, "components"))]) {
    const source = readFileSync(file, "utf8");
    if (!/^\s*["']use client["']/.test(source)) continue;
    for (const [statement] of source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["']@\/lib\/i18n\/(?:en|tr|dictionaries)\b[^"']*["'];?/gm)) {
      offenders.push(`${relative(root, file)}: ${statement}`);
    }
  }
  assert.deepEqual(offenders, []);
});
