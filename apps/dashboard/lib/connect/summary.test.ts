import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { KeyConversion } from "../casper/keys";
import { readGatewayPrices } from "../gateways/prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { connect as en } from "../i18n/en/connect";
import { connect as tr } from "../i18n/tr/connect";
import { deriveConnectForm, INITIAL_SHARED, type SharedSettings } from "./form";
import { gatewayQuote, type GatewayQuote } from "./quote";
import { EMPTY_LIMITS, readConnectStart, type LimitValues } from "./start";
import { summaryRows, tokenUnit, type SummaryInput, type SummaryRow } from "./summary";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const QUOTE = gatewayQuote(
  PUBLIC_TEST_GATEWAY,
  readGatewayPrices(PUBLIC_TEST_GATEWAY, fixture("public-test-gateway.x402.json"), fixture("public-test-gateway.pricing.json"), new Date("2026-12-11T02:00:00Z")),
)!;

const PRESET = readConnectStart(null).listed;
const WCSPR = OFFICIAL_WCSPR["casper:casper-test"];
const CX402 = PUBLIC_TEST_GATEWAY.assets[1]!.hash;
const SELLER = `00${"ab".repeat(32)}`;
const UNKNOWN_TOKEN = "cd".repeat(32);

/** The setup's state as useConnectForm holds it, for some typed values. */
function state(values: Partial<LimitValues>, shared: Partial<SharedSettings> = {}, quote: GatewayQuote | null = QUOTE): SummaryInput {
  const typed = { ...EMPTY_LIMITS, ...values };
  const settings = { ...INITIAL_SHARED, ...shared };
  const form = deriveConnectForm({ values: typed, shared: settings, network: "testnet", conversions: new Map<string, KeyConversion>() });
  return { form, shared: settings, values: typed, quote };
}
const byKey = (rows: SummaryRow[]) => Object.fromEntries(rows.map((row) => [row.key, row]));

test("the public test preset reads in plain words: a named seller, a named token, amounts with their dollar value", () => {
  const rows = summaryRows(state(PRESET), en, "en");
  assert.deepEqual(rows.map((row) => row.key), ["sellers", "tokens", "perCall", "session"]);
  assert.deepEqual(rows.map((row) => row.label), [en.limits.sellers.label, en.limits.tokens.label, en.limits.perCall.label, en.limits.perSession.label]);
  assert.deepEqual(rows.map((row) => row.value), [en.names.publicTestName, "Wrapped CSPR (test)", "1 WCSPR", "60 WCSPR"]);
  assert.deepEqual(rows.map((row) => row.note), [null, null, "about $0.0017", "about $0.10"]);
  // Names are words, not program text; only the two amounts are amounts.
  assert.deepEqual(rows.map((row) => row.program), [false, false, false, false]);
  assert.deepEqual(rows.map((row) => row.amount), [false, false, true, true]);
});

test("the Turkish page gets Turkish labels, names and a decimal comma", () => {
  const rows = summaryRows(state(PRESET), tr, "tr");
  assert.deepEqual(rows.map((row) => row.label), [tr.limits.sellers.label, tr.limits.tokens.label, tr.limits.perCall.label, tr.limits.perSession.label]);
  assert.equal(rows[0]!.value, tr.names.publicTestName);
  assert.deepEqual(rows.map((row) => row.note), [null, null, "yaklaşık $0,0017", "yaklaşık $0,10"]);
  assert.equal(byKey(summaryRows(state({ sellers: SELLER, assets: CX402, perCall: "1234.5", session: "20000" }), tr, "tr")).perCall!.value, "1234,5 CX402");
});

test("an empty setup has no value yet: the box shows what is missing instead", () => {
  for (const row of summaryRows(state({}), en, "en")) {
    assert.equal(row.value, null, row.key);
    assert.equal(row.note, null, row.key);
    assert.equal(row.program, false, row.key);
  }
});

test("an opt-out is said in words: anyone, any token, no limit", () => {
  const rows = byKey(summaryRows(state({}, { allowAnySeller: true, allowUnlimitedBudget: true }), en, "en"));
  assert.equal(rows.sellers!.value, en.box.anyone);
  assert.equal(rows.tokens!.value, en.box.anyToken);
  assert.equal(rows.perCall!.value, en.box.noLimit);
  assert.equal(rows.session!.value, en.box.noLimit);
  // The opt-out only speaks for an empty field: a typed seller, token or amount is shown as typed.
  const typed = byKey(summaryRows(state({ sellers: SELLER, assets: WCSPR, perCall: "2" }, { allowAnySeller: true, allowUnlimitedBudget: true }), en, "en"));
  assert.equal(typed.sellers!.value, "00abab…abab");
  assert.equal(typed.tokens!.value, "Wrapped CSPR (test)");
  assert.equal(typed.perCall!.value, "2 WCSPR");
  assert.equal(typed.session!.value, en.box.noLimit);
  // An amount that is typed but not valid is not "no limit".
  assert.equal(byKey(summaryRows(state({ perCall: "x" }, { allowUnlimitedBudget: true }), en, "en")).perCall!.value, null);
});

test("an account or a token this site cannot name is shortened and marked as program text", () => {
  const rows = byKey(summaryRows(state({ sellers: SELLER, assets: `${UNKNOWN_TOKEN}\n${WCSPR}`, perCall: "0.5", session: "x" }, {}, null), en, "en"));
  assert.deepEqual(rows.sellers, { key: "sellers", label: en.limits.sellers.label, value: "00abab…abab", note: null, program: true, amount: false });
  assert.equal(rows.tokens!.value, "cdcdcd…cdcd, Wrapped CSPR (test)");
  assert.equal(rows.tokens!.program, true);
  // Two tokens: the amounts have no single unit, and no dollar value.
  assert.equal(rows.perCall!.value, "0.5 tokens");
  assert.equal(rows.perCall!.note, null);
  assert.equal(rows.session!.value, null);
});

test("only the official token at a listed gateway's rate has a dollar value", () => {
  const amounts = { sellers: SELLER, perCall: "1", session: "60" };
  assert.equal(byKey(summaryRows(state({ ...amounts, assets: WCSPR }), en, "en")).session!.note, "about $0.10");
  // CasCet's test token has no dollar value; without live prices nothing has one.
  assert.equal(byKey(summaryRows(state({ ...amounts, assets: CX402 }), en, "en")).session!.note, null);
  assert.equal(byKey(summaryRows(state({ ...amounts, assets: WCSPR }, {}, null), en, "en")).session!.note, null);
});

test("the unit of the amounts is the one allowed token's symbol, and \"tokens\" otherwise", () => {
  assert.equal(tokenUnit([WCSPR], en), "WCSPR");
  assert.equal(tokenUnit([CX402], tr), "CX402");
  assert.equal(tokenUnit([], en), en.limits.unitTokens);
  assert.equal(tokenUnit([UNKNOWN_TOKEN], tr), tr.limits.unitTokens);
  assert.equal(tokenUnit([WCSPR, CX402], en), en.limits.unitTokens);
});
