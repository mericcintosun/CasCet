import { test } from "node:test";
import assert from "node:assert/strict";
import { LANGS } from "./config";
import { getDictionary } from "./dictionaries";

/**
 * The owner's rule of 2026-12-11: no technical detail on the site. The home flow diagram speaks plain words: no
 * protocol names, env vars, amounts or program output, and its four limits carry the names the owner gave.
 */
const JARGON = /x402|\bMCP\b|CASCET_|facilitator|gateway|bridge|köprü|CEP-18|EIP-712|\bHTTP\b|\b402\b|payTo|\basset\b|settle|\bgas\b|WCSPR|CX402|motes|\d/i;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

test("the flow diagram's strings carry no technical words or numbers, in every language", () => {
  for (const lang of LANGS) {
    const offenders = strings(getDictionary(lang).flow).filter((text) => JARGON.test(text));
    assert.deepEqual(offenders, [], lang);
  }
});

test("the four limits carry the owner's plain names", () => {
  assert.deepEqual(getDictionary("en").flow.limits, {
    payTo: "Who it can pay",
    asset: "Which token",
    perCall: "Most per call",
    perSession: "Most per session",
  });
  assert.deepEqual(getDictionary("tr").flow.limits, {
    payTo: "Kime ödeyebilir",
    asset: "Hangi token",
    perCall: "Çağrı başına en fazla",
    perSession: "Oturum başına en fazla",
  });
});

test("the diagram stays honest: test network today, a blocked call pays nothing", () => {
  const en = getDictionary("en").flow;
  assert.match(en.nodes.casper.label, /test network/);
  assert.match(en.nodes.casper.note, /mainnet is not open yet/);
  assert.match(en.outcome.refused, /^Blocked: over your per-call limit\./);
  assert.match(en.outcome.paid, /^Paid\./);
  const tr = getDictionary("tr").flow;
  assert.match(tr.nodes.casper.label, /test ağı/);
  assert.match(tr.nodes.casper.note, /ana ağ henüz açılmadı/);
  assert.match(tr.outcome.refused, /^Engellendi: /);
  assert.match(tr.outcome.paid, /^Ödendi\./);
});
