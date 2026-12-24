#!/usr/bin/env node
// Prints one version's section of CHANGELOG.md, which is the text of its
// GitHub Release. No dependencies; Node 22 or newer.
//
//   node scripts/release-notes.mjs          the version in packages/cli/package.json
//   node scripts/release-notes.mjs v0.1.2   that version (the "v" is optional)
//
// It fails when CHANGELOG.md has no notes for the version. ci.yml runs it for
// the current version and publish.yml for the tag, so no version reaches npm
// without notes.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY = "https://github.com/mericcintosun/CasCet";

const read = (file) => readFileSync(join(ROOT, file), "utf8");
const version = (process.argv[2] ?? JSON.parse(read("packages/cli/package.json")).version).replace(/^v/, "");

const notes = [];
let inSection = false;
let inCode = false;
for (const line of read("CHANGELOG.md").split(/\r?\n/)) {
  if (line.trimStart().startsWith("```")) inCode = !inCode;
  if (!inCode && line.startsWith("## ")) inSection = line.split(" ")[1] === version;
  else if (inSection) notes.push(line);
}

const text = notes.join("\n").trim();
if (!text) {
  console.error(`CHANGELOG.md has no notes for ${version}: add a "## ${version} (YYYY-MM-DD)" section`);
  process.exit(1);
}
// A relative link works in the repository but not on a release page.
console.log(text.replace(/\]\((?![a-z]+:|#)/g, `](${REPOSITORY}/blob/v${version}/`));
