#!/usr/bin/env node
// Docs check for every tracked file. No dependencies; Node 22 or newer.
//
//   node scripts/check-docs.mjs
//
// It fails, and prints file:line for every hit, when:
//   1. a tracked file outside docs/archive/ contains a retired or false phrase
//      (BANNED below, case-insensitive, across line breaks and Markdown markup);
//   2. a command that runs or installs a @cascet package does not pin the exact
//      version in that package's package.json. For example "npx @cascet/cli wrap"
//      (no version), "npx -y @cascet/cli@0.1.0 connect" or "npm i @cascet/client"
//      fail, while prose such as "0.1.0 is deprecated" and a placeholder such as
//      "npx -y @cascet/cli@<version>" pass.
//
// docs/archive/ holds historical documents and is not checked. Neither is this
// file, which has to name the phrases. Test files are skipped by the second
// check only: they feed deliberately wrong version specs to the code they test.
// A line that must keep a hit goes into ALLOW with the reason. A file that
// names the phrases in order to keep them out of the product goes into
// PHRASE_LISTS: the first check skips it. Hits in the files listed in PENDING,
// which other pull requests rewrite, are printed as warnings and do not fail
// the check until those pull requests land.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SELF = "scripts/check-docs.mjs";
const ARCHIVE = "docs/archive/";

/** Retired slogans and claims that are not true. Matched case-insensitively. */
const BANNED = [
  "Stripe for MCP",
  "stripe-for-mcp",
  "Payments that cascade",
  "first on Casper",
  "live on Casper mainnet",
  "real funds",
  "Not a demo",
  "full security review",
  "flagship",
];

/**
 * Lines allowed to keep a hit: { file, text, why }. `text` is an exact
 * substring of the line; `why` says why the line must stay as it is. Only a
 * line where the phrase is accurate belongs here, such as a mainnet warning.
 */
const ALLOW = [
  {
    file: "packages/cli/src/connect-config.ts",
    text: "MAINNET payments enabled (casper:casper): these are real funds.",
    why: "the bridge's own warning when it is set to pay on mainnet, where the tokens have value",
  },
];

/**
 * Paths that other pull requests rewrite: { path, until }. A path that ends in
 * "/" is a folder. Hits there are printed as warnings and do not fail the
 * check, so CI stays green while those pull requests are open. When a path has
 * no hits left, the check says so: remove its entry, and from then on a hit
 * there fails like anywhere else.
 */
const PENDING = [];

/**
 * Files that name the phrases on purpose, to keep them out of the product:
 * { file, why }. The phrase check skips these files; the version check still
 * reads them. An entry whose file has no phrase left fails the check, so the
 * list cannot go stale.
 */
const PHRASE_LISTS = [
  {
    file: "apps/dashboard/lib/site/constants.ts",
    why: "BANNED_PHRASES, the list the website's tests search its constants and pages for",
  },
  {
    file: "apps/dashboard/lib/i18n/banned.ts",
    why: "the list the website's tests search every English and Turkish string for",
  },
  {
    file: "apps/dashboard/lib/home/view.test.ts",
    why: "asserts that the home page's strings contain none of the phrases",
  },
  {
    file: "apps/dashboard/lib/sell/page.test.ts",
    why: "asserts that the /sell strings contain none of the phrases",
  },
];

/** The four public packages, released together. */
const PACKAGES = ["core", "client", "gateway", "cli"];

function fail(message) {
  console.error(`check-docs: ${message}`);
  process.exit(2);
}

function trackedFiles() {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    return out.split("\0").filter(Boolean);
  } catch (err) {
    fail(`cannot list tracked files with git ls-files (${err instanceof Error ? err.message : String(err)})`);
  }
}

function packageVersions() {
  const versions = new Map();
  for (const name of PACKAGES) {
    const manifest = JSON.parse(readFileSync(join(ROOT, "packages", name, "package.json"), "utf8"));
    if (manifest.name !== `@cascet/${name}` || typeof manifest.version !== "string") {
      fail(`packages/${name}/package.json does not describe @cascet/${name}`);
    }
    versions.set(manifest.name, manifest.version);
  }
  return versions;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Words may be split by spaces, line breaks, hyphens or Markdown markup (* _ `).
const SEPARATOR = "[\\s*_`-]+";
const BANNED_PATTERNS = BANNED.map((phrase) => ({
  phrase,
  re: new RegExp(`\\b${phrase.split(/[\s-]+/).map(escapeRegExp).join(SEPARATOR)}\\b`, "giu"),
}));

const TEST_FILE = /(^|\/)(tests?|__tests__)\/|\.test\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.py$/;

// Something that runs a package: npx, bunx, pnpx, pnpm dlx, yarn dlx, npm exec.
const RUNNER = /\b(?:npx|bunx|pnpx|(?:pnpm|yarn)\s+dlx|npm\s+(?:exec|x))\b/g;
// Something that installs a package.
const INSTALLER = /\b(?:npm\s+(?:i|install|add|update|up)|pnpm\s+(?:add|i|install|up|update)|yarn\s+(?:global\s+)?add|bun\s+(?:add|i|install))\b/g;
// A @cascet package name and an optional @version spec.
const SPEC = /@cascet\/(core|client|gateway|cli)(?:@([^\s"'`,)\]}]+))?/g;
// A CLI spec followed by a subcommand: "@cascet/cli@0.1.0 connect".
const SPEC_THEN_SUBCOMMAND = /@cascet\/cli(?:@([^\s"'`,)\]}]+))?["'`]?[ \t]+(?:init|wrap|connect|account-hash)\b/g;
// An args array entry followed by a subcommand: ["-y", "@cascet/cli@0.1.1", "connect", …].
const ARGS_ENTRY = /["']@cascet\/cli(?:@([^"'\s]*))?["']\s*,\s*["'](?:init|wrap|connect|account-hash)["']/g;

function lineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  return starts;
}

function lineOf(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Checks one version spec; returns a problem or undefined. */
function specProblem(pkg, spec, versions) {
  const want = versions.get(pkg);
  if (spec === undefined || spec === "") return `${pkg} without a version: pin ${pkg}@${want}`;
  const clean = spec.replace(/[.,;:!?]+$/, "");
  if (clean.startsWith("$")) return undefined; // built at run time (${CLI_VERSION}, $VERSION)
  if (clean.startsWith("<")) return undefined; // a placeholder the reader fills in (@<version>)
  if (clean !== want) return `${pkg}@${clean} does not match packages/${pkg.slice("@cascet/".length)}/package.json (${want})`;
  return undefined;
}

function checkFile(file, text, versions) {
  const hits = [];
  const starts = lineStarts(text);
  const lines = text.split("\n");
  const seen = new Set();
  const add = (index, kind, message) => {
    const line = lineOf(starts, index);
    // "Stripe for MCP" and "stripe-for-mcp" find the same text: report it once.
    const key = kind === "phrase" ? `${index}:phrase` : `${line}:${kind}:${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push({ file, line, kind, message, source: (lines[line - 1] ?? "").replace(/\r$/, "") });
  };

  for (const { phrase, re } of BANNED_PATTERNS) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) add(m.index, "phrase", `retired or false phrase "${phrase}": "${m[0].replace(/\s+/g, " ")}"`);
  }

  if (!TEST_FILE.test(file) && text.includes("@cascet/")) {
    lines.forEach((rawLine, i) => {
      const line = rawLine.replace(/\r$/, "");
      const offset = starts[i];
      for (const [re, onlyCli] of [
        [RUNNER, true],
        [INSTALLER, false],
      ]) {
        re.lastIndex = 0;
        const first = re.exec(line);
        if (!first) continue;
        SPEC.lastIndex = first.index;
        for (const m of line.matchAll(SPEC)) {
          if (m.index < first.index) continue;
          const pkg = `@cascet/${m[1]}`;
          if (onlyCli && pkg !== "@cascet/cli") continue;
          const problem = specProblem(pkg, m[2], versions);
          if (problem) add(offset + m.index, "pin", problem);
        }
      }
    });
    for (const re of [SPEC_THEN_SUBCOMMAND, ARGS_ENTRY]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const problem = specProblem("@cascet/cli", m[1], versions);
        if (problem) add(m.index, "pin", problem);
      }
    }
  }
  return hits.sort((a, b) => a.line - b.line);
}

const versions = packageVersions();
const allowUsed = new Set();
const listUsed = new Set();
const problems = [];
const pendingHits = [];
let checked = 0;

/** Index of the PENDING entry that covers `file`, or -1. */
const pendingIndex = (file) => PENDING.findIndex((p) => (p.path.endsWith("/") ? file.startsWith(p.path) : file === p.path));

for (const file of trackedFiles()) {
  if (file === SELF || file.startsWith(ARCHIVE)) continue;
  let buffer;
  try {
    buffer = readFileSync(join(ROOT, file));
  } catch {
    continue; // deleted in the working tree
  }
  if (buffer.subarray(0, 8000).includes(0)) continue; // binary
  checked++;
  const phraseList = PHRASE_LISTS.findIndex((l) => l.file === file);
  for (const hit of checkFile(file, buffer.toString("utf8"), versions)) {
    if (hit.kind === "phrase" && phraseList >= 0) {
      listUsed.add(phraseList);
      continue;
    }
    const allowed = ALLOW.findIndex((a) => a.file === hit.file && hit.source.includes(a.text));
    if (allowed >= 0) {
      allowUsed.add(allowed);
      continue;
    }
    const pending = pendingIndex(hit.file);
    if (pending >= 0) pendingHits.push({ ...hit, pending });
    else problems.push(hit);
  }
}

ALLOW.forEach((a, i) => {
  if (!allowUsed.has(i)) problems.push({ file: a.file, line: 0, kind: "allow", message: `ALLOW entry matches nothing, remove it: "${a.text}"`, source: "" });
});
PHRASE_LISTS.forEach((l, i) => {
  if (!listUsed.has(i)) problems.push({ file: l.file, line: 0, kind: "list", message: "PHRASE_LISTS entry names a file with no phrase in it (moved, deleted or reworded): update or remove the entry", source: "" });
});

const print = (p) => {
  console.log(`${p.file}:${p.line}: [${p.kind}] ${p.message}`);
  if (p.source) console.log(`    ${p.source.trim().slice(0, 200)}`);
};

if (pendingHits.length > 0) {
  console.log("Known hits in files that other pull requests rewrite. They do not fail the check yet:");
  PENDING.forEach((entry, i) => {
    const hits = pendingHits.filter((h) => h.pending === i);
    if (hits.length === 0) return;
    console.log(`\n${entry.path}: ${hits.length} hit(s), pending until ${entry.until}`);
    hits.forEach(print);
  });
  console.log("");
}
PENDING.forEach((entry, i) => {
  if (!pendingHits.some((h) => h.pending === i)) {
    console.log(`check-docs: ${entry.path} has no hits left. Remove it from PENDING in ${SELF}, so that a new hit there fails.`);
  }
});

for (const p of problems) print(p);
if (problems.length > 0) {
  console.log(`\ncheck-docs: ${problems.length} problem(s) in ${new Set(problems.map((p) => p.file)).size} file(s); ${checked} files checked.`);
  console.log("Reword retired phrases (docs/archive/ is exempt) and pin every @cascet command to the version in its package.json.");
  process.exit(1);
}
const pendingNote = pendingHits.length > 0 ? `; ${pendingHits.length} known hit(s) in pending files, listed above` : "";
console.log(`check-docs: ${checked} tracked files OK (@cascet/cli ${versions.get("@cascet/cli")})${pendingNote}.`);
