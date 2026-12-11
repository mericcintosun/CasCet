import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Owner decisions of 2026-12-11 (design-v5.md, owner addendum): the site names no 2027 date (no mainnet date, no
 * design-partner window) and no X account but @cascet_app. This test reads every dictionary and every module under
 * lib/ (tests excluded), the components, the routes and the share-image script, and fails on "2027" or
 * "cascet_xyz". Dates inside tests of date formatting are test data, not site copy, so tests are not read.
 */
const root = new URL("../..", import.meta.url).pathname;
const SCANNED = ["lib", "components", "app", "scripts"];
const FORBIDDEN: readonly RegExp[] = [/\b2027\b/, /cascet_xyz/i];

/**
 * Files the other v5 branches clean up (the addendum gives each page's files to its builder), keyed by path, with
 * the branch that cleans each one. A ratchet: an entry must still need its fix, so once a branch is merged this test
 * names the entries to delete, and the list can only shrink until it is empty.
 */
const PENDING: Readonly<Record<string, string>> = {
  "lib/i18n/en/home.ts": "feat/site-v5-home",
  "lib/i18n/tr/home.ts": "feat/site-v5-home",
  "lib/i18n/en/connect.ts": "feat/site-v5-connect",
  "lib/i18n/tr/connect.ts": "feat/site-v5-connect",
  "lib/i18n/en/tools.ts": "feat/site-v5-tools",
  "lib/i18n/tr/tools.ts": "feat/site-v5-tools",
  "lib/tools-page.ts": "feat/site-v5-tools",
  "lib/i18n/en/sell.ts": "feat/site-v5-sell",
  "lib/i18n/tr/sell.ts": "feat/site-v5-sell",
  "lib/sell-content.ts": "feat/site-v5-sell",
};

function files(path: string): string[] {
  if (!existsSync(path)) return [];
  if (statSync(path).isDirectory()) {
    return readdirSync(path).flatMap((name) => (name === "node_modules" || name.startsWith(".") ? [] : files(join(path, name))));
  }
  return /\.(ts|tsx|mjs)$/.test(path) && !/\.test\.ts$/.test(path) ? [path] : [];
}

/** Every scanned file as [repo-relative path, the forbidden patterns it contains]. */
const scanned = SCANNED.flatMap((dir) => files(join(root, dir))).map((file) => {
  const text = readFileSync(file, "utf8");
  return [relative(root, file), FORBIDDEN.filter((re) => re.test(text)).map(String)] as const;
});

test("no dictionary, lib module, component, route or share-image script names a 2027 date or @cascet_xyz", () => {
  assert.ok(scanned.some(([path]) => path === "lib/i18n/en/common.ts"), "the scan reaches the dictionaries");
  const offenders = scanned.filter(([path, found]) => found.length > 0 && !(path in PENDING)).map(([path, found]) => `${path}: ${found.join(", ")}`);
  assert.deepEqual(offenders, []);
});

test("every PENDING entry still waits for its branch: delete the entries this test names", () => {
  const found = new Map(scanned);
  const clean = Object.entries(PENDING)
    .filter(([path]) => (found.get(path) ?? []).length === 0)
    .map(([path, branch]) => `${path} (${branch} is merged: delete this entry)`);
  assert.deepEqual(clean, []);
});
