import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BANNED } from "./banned";
import { LANGS, type Lang } from "./config";
import { getDictionary } from "./dictionaries";
import { parseRich } from "./format";

const here = new URL(".", import.meta.url).pathname;

/** Every dictionary module, found on disk: lib/i18n/en/*.ts (tests excluded). English is the source. */
const MODULES = readdirSync(join(here, "en"))
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
  .map((name) => name.slice(0, -3))
  .sort();

/** The values a module exports (the dictionary object; types are erased). */
async function load(lang: Lang, name: string): Promise<Record<string, unknown>> {
  const mod = (await import(pathToFileURL(join(here, lang, `${name}.ts`)).href)) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(mod).filter(([key]) => key !== "default" && key !== "__esModule"));
}

/** Every leaf as "path:type", arrays with their length, so two languages must match exactly. */
function shape(value: unknown, path = ""): string[] {
  if (typeof value === "string") return [`${path}:string`];
  if (Array.isArray(value)) return [`${path}:array(${value.length})`, ...value.flatMap((item, i) => shape(item, `${path}[${i}]`))];
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .flatMap((key) => shape((value as Record<string, unknown>)[key], path ? `${path}.${key}` : key));
  }
  return [`${path}:${typeof value}`];
}

function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [];
}

const tokens = (text: string) => [...text.matchAll(/\{\w+\}|<\/?\w+>/g)].map((m) => m[0]).sort();

test("lib/i18n/en has dictionary modules and every one is registered in getDictionary", () => {
  assert.ok(MODULES.includes("common"), "common.ts");
  for (const lang of LANGS) assert.deepEqual(Object.keys(getDictionary(lang)).sort(), MODULES, lang);
});

test("every language has exactly the modules, keys, array lengths and value types of English", async () => {
  for (const lang of LANGS) {
    assert.deepEqual(
      readdirSync(join(here, lang)).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts")).map((n) => n.slice(0, -3)).sort(),
      MODULES,
      `${lang} modules`,
    );
    for (const name of MODULES) {
      const en = await load("en", name);
      const other = await load(lang, name);
      assert.deepEqual(shape(other), shape(en), `${lang}/${name}.ts`);
      // getDictionary serves the same objects the files export.
      assert.deepEqual(shape(getDictionary(lang)[name as keyof ReturnType<typeof getDictionary>]), shape(Object.values(en)[0]), `${lang} getDictionary().${name}`);
    }
  }
});

test("no string is empty, the markup parses, and every translation keeps the {placeholders} and <tags> of English", () => {
  const en = new Map(leaves(getDictionary("en")));
  for (const lang of LANGS) {
    for (const [path, text] of leaves(getDictionary(lang))) {
      assert.ok(text.trim().length > 0, `${lang} ${path} is empty`);
      assert.deepEqual(tokens(text), tokens(en.get(path) ?? ""), `${lang} ${path}`);
      assert.doesNotThrow(() => parseRich(text), `${lang} ${path}`);
    }
  }
});

test("no dictionary uses a banned phrase", () => {
  for (const lang of LANGS) {
    const lists = lang === "en" ? [BANNED.en] : [BANNED.en, BANNED[lang]];
    for (const [path, text] of leaves(getDictionary(lang))) {
      const lower = text.toLocaleLowerCase(lang);
      for (const phrase of lists.flat()) {
        assert.ok(!lower.includes(phrase.toLocaleLowerCase(lang)), `${lang} ${path} contains "${phrase}"`);
      }
    }
  }
});

test("the owner-approved English lines are word for word", () => {
  const { facts } = getDictionary("en").common;
  assert.equal(facts.statusLine, "Live on Casper testnet · Mainnet planned for January 2027");
  assert.equal(facts.feeLine, "No fees during the pilot: payments go straight from the buyer to the seller.");
  assert.equal(facts.securityLine, "Internal security reviews, not externally audited");
  assert.equal(facts.testToken, "CX402 (CasCet test token)");
  assert.equal(facts.csprUsdLine, "csprUSD is still in development, with no confirmed mainnet launch date or timeline.");
  assert.equal(facts.replyTime, "We reply within two business days.");
  assert.equal(facts.cohort, "Casper Forward · Cohort 1");
  assert.equal(facts.buildathon, "2nd place, Casper Agentic Buildathon 2026");
});

test("Turkish strings are translated, not copied from English", () => {
  const en = new Map(leaves(getDictionary("en")));
  // Names and codes that read the same in both languages.
  const same = new Set(["GitHub", "{handle}"]);
  for (const [path, text] of leaves(getDictionary("tr"))) {
    if (same.has(text)) continue;
    assert.notEqual(text, en.get(path), `tr ${path} is the English text`);
  }
});
