import { test } from "node:test";
import assert from "node:assert/strict";
import type { KeyConversion } from "./casper/keys";
import { EMPTY_LIMITS, readConnectStart, type LimitValues } from "./connect-config";
import { deriveConnectForm, INITIAL_SHARED, type SharedSettings } from "./connect-form";
import { stepSummaries } from "./connect-step-summary";
import { getDictionary } from "./i18n/dictionaries";

const NONE = new Map<string, KeyConversion>();
const en = getDictionary("en").connect;
const tr = getDictionary("tr").connect;

const summaries = (values: LimitValues, shared: SharedSettings = INITIAL_SHARED, usingListed = false, lang: "en" | "tr" = "en") =>
  stepSummaries(
    { usingListed, form: deriveConnectForm({ values, shared, network: "testnet", conversions: NONE }), values, shared, outputName: "Claude Code" },
    lang === "en" ? en : tr,
    lang,
  );

test("the public test preset: the gateway's name, the key path, both limits in WCSPR, the token's symbol, the app", () => {
  const s = summaries(readConnectStart(null).listed, INITIAL_SHARED, true);
  assert.deepEqual(s.gateway, { text: en.names.publicTestTab, program: false });
  assert.deepEqual(s.key, { text: "~/.cascet/agent.pem", program: true });
  assert.deepEqual(s.limits, { text: "1 WCSPR a call · 60 WCSPR a session", program: false });
  assert.deepEqual(s.tokens, { text: "WCSPR", program: false });
  assert.deepEqual(s.client, { text: "Claude Code", program: false });
});

test("another gateway: its host; decimals in Turkish; an unlisted token by its short hash; several tokens counted", () => {
  const values: LimitValues = { ...EMPTY_LIMITS, gatewayUrl: "https://gw.example.com/mcp", perCall: "0.5", session: "12.25", assets: "ab".repeat(32), decimals: "9" };
  const s = summaries(values, { ...INITIAL_SHARED, keyAlgorithm: "secp256k1" }, false, "tr");
  assert.deepEqual(s.gateway, { text: "gw.example.com", program: true });
  assert.deepEqual(s.key, { text: "~/.cascet/agent.pem · secp256k1", program: true });
  assert.equal(s.limits.text, "çağrı başına 0,5 token · oturumda 12,25 token");
  assert.deepEqual(s.tokens, { text: "ababab…abab", program: true });
  const many = summaries({ ...values, assets: `${"ab".repeat(32)}\n${"cd".repeat(32)}` });
  assert.equal(many.tokens.text, "2 tokens");
});

test("what is empty or invalid reads 'not set'", () => {
  const s = summaries({ ...EMPTY_LIMITS, gatewayUrl: "ftp://nope", perCall: "abc", session: "5" }, { ...INITIAL_SHARED, keyPath: "  " });
  for (const step of ["gateway", "key", "limits", "tokens"] as const) assert.deepEqual(s[step], { text: en.steps.notSet, program: false }, step);
});
