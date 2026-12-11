import { test } from "node:test";
import assert from "node:assert/strict";
import { GLOSSARY_KEYS, isGlossaryKey, parseTermSpec, termSpecsIn } from "./glossary";
import { LANGS } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { parseRich } from "./i18n/format";

function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [];
}

test("a term spec names a glossary key and, optionally, the form the sentence shows", () => {
  assert.deepEqual(parseTermSpec("x402"), { key: "x402", display: "x402" });
  assert.deepEqual(parseTermSpec("mcp"), { key: "mcp", display: "MCP" });
  assert.deepEqual(parseTermSpec("wcspr"), { key: "wcspr", display: "WCSPR" });
  assert.deepEqual(parseTermSpec("gateway"), { key: "gateway", display: "gateway" });
  assert.deepEqual(parseTermSpec("gateway|gateway'i"), { key: "gateway", display: "gateway'i" });
  assert.deepEqual(parseTermSpec("bridge|Bridge"), { key: "bridge", display: "Bridge" });
  assert.deepEqual(parseTermSpec("testnet|test ağında"), { key: "testnet", display: "test ağında" });
  assert.throws(() => parseTermSpec("stablecoin"), /unknown term/);
  assert.throws(() => parseTermSpec("Gateway"), /unknown term/);
  assert.throws(() => parseTermSpec("gateway| "), /empty text/);
  assert.equal(isGlossaryKey("bridge"), true);
  assert.equal(isGlossaryKey("toString"), false);
});

test("term specs are found in a string and parse as rich text", () => {
  const text = "Your agent pays the <term>gateway|gateway'i</term> in <term>wcspr</term>.";
  assert.deepEqual(termSpecsIn(text), ["gateway|gateway'i", "wcspr"]);
  assert.deepEqual(
    parseRich(text).filter((part) => part.tag === "term").map((part) => part.text),
    ["gateway|gateway'i", "wcspr"],
  );
});

test("every language explains exactly the glossary's keys", () => {
  for (const lang of LANGS) {
    const { terms, ui } = getDictionary(lang).glossary;
    assert.deepEqual(Object.keys(terms).sort(), [...GLOSSARY_KEYS].sort(), lang);
    assert.ok(ui.title.trim(), `${lang} glossary.ui.title`);
    for (const key of GLOSSARY_KEYS) {
      assert.ok(terms[key].term.trim() && terms[key].definition.trim(), `${lang} ${key}`);
      // A definition is one or two plain sentences: no markup, so the popover never needs a renderer.
      assert.ok(!/[<>{}]/.test(terms[key].definition), `${lang} ${key} definition has markup`);
    }
  }
});

test("every <term> in every dictionary names a glossary word, the same one in every language", () => {
  const en = new Map(leaves(getDictionary("en")).map(([path, text]) => [path, termSpecsIn(text).map((s) => parseTermSpec(s).key)]));
  for (const lang of LANGS) {
    for (const [path, text] of leaves(getDictionary(lang))) {
      const keys = termSpecsIn(text).map((spec) => {
        assert.doesNotThrow(() => parseTermSpec(spec), `${lang} ${path}: <term>${spec}</term>`);
        return parseTermSpec(spec).key;
      });
      assert.deepEqual(keys.sort(), [...(en.get(path) ?? [])].sort(), `${lang} ${path}`);
    }
  }
});
