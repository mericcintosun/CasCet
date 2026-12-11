import { test } from "node:test";
import assert from "node:assert/strict";
import { LANGS } from "./config";
import { getDictionary } from "./dictionaries";

/**
 * The owner's rule of 2026-12-11 (22:30): no technical detail on the site. The chrome's strings (meta, header,
 * menu, palette, footer, the 404 and error pages) speak plain words: no protocol names, env vars or package names.
 * `facts` is left out: those are owner-approved lines the pages quote word for word.
 */
const JARGON = /x402|\bMCP\b|CASCET_|facilitator|CEP-18|EIP-712|\bHTTP\b|payTo|@cascet\/|npm|settlement|\bgas\b|SECURITY\.md|Apache/i;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

test("the chrome's strings carry no technical words, in every language", () => {
  for (const lang of LANGS) {
    const { facts: _facts, ...chrome } = getDictionary(lang).common;
    const offenders = strings(chrome).filter((text) => JARGON.test(text));
    assert.deepEqual(offenders, [], lang);
  }
});
