import { test } from "node:test";
import assert from "node:assert/strict";
import { languageHref } from "./language-href";

const at = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });

test("languageHref keeps the page, the query and the section, in the other language", () => {
  assert.equal(languageHref("tr", at("/connect", "?preset=public-test", "#setup")), "/tr/connect?preset=public-test#setup");
  assert.equal(languageHref("en", at("/tr/sell", "", "#apply")), "/sell#apply");
  assert.equal(languageHref("tr", at("/")), "/tr");
  assert.equal(languageHref("en", at("/tr")), "/");
  assert.equal(languageHref("en", at("/tr/tools", "", "#public-test-gateway")), "/tools#public-test-gateway");
});

test("an unknown path stays itself, so the other language answers its own 404", () => {
  assert.equal(languageHref("tr", at("/nope")), "/tr/nope");
  assert.equal(languageHref("en", at("/tr/nope", "?a=1")), "/nope?a=1");
});
