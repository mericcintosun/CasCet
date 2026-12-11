import { test } from "node:test";
import assert from "node:assert/strict";
import type { KeyConversion } from "./casper/keys";
import { CONTRACT_SELLER_ERROR, EMPTY_LIMITS, readConnectStart, type ConnectWarningCode, type LimitValues } from "./connect-config";
import {
  deriveConnectForm,
  DETAILS_INPUT_IDS,
  FIELD_IN_DETAILS,
  FIELD_INPUT_ID,
  INITIAL_SHARED,
  isSetupOutput,
  sellerEntries,
  sellerPublicKeys,
  splitList,
  WARNING_INPUT_ID,
  warningsFor,
  type ConnectFormInput,
  type MissingField,
} from "./connect-form";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "./gateways";

const PRESET = readConnectStart(null).listed;
const SELLER = `00${"ab".repeat(32)}`;
const TOKEN = "cd".repeat(32);
const NONE = new Map<string, KeyConversion>();

const input = (values: Partial<LimitValues>, rest: Partial<ConnectFormInput> = {}): ConnectFormInput => ({
  values: { ...EMPTY_LIMITS, ...values },
  shared: { ...INITIAL_SHARED },
  network: "testnet",
  conversions: NONE,
  ...rest,
});

test("the public test preset is ready: one seller, one token, both limits, nothing blocks", () => {
  const form = deriveConnectForm(input(PRESET));
  assert.deepEqual(form.blocking, []);
  assert.ok(form.settings);
  assert.equal(form.settings.gatewayUrl, PUBLIC_TEST_GATEWAY.mcpUrl);
  assert.deepEqual(form.settings.allowedPayTo, [PUBLIC_TEST_GATEWAY.payTo]);
  assert.deepEqual(form.settings.allowedAssets, [OFFICIAL_WCSPR["casper:casper-test"]]);
  assert.equal(form.settings.maxPerCallRaw, "1000000000");
  assert.equal(form.settings.maxSessionRaw, "60000000000");
  // The default key path starts with ~/: only the JSON output cannot use it.
  assert.deepEqual(form.warnings.map((w) => w.code), ["jsonKeyPath"]);
  assert.deepEqual(warningsFor(form, "claude"), []);
  assert.deepEqual(warningsFor(form, "json").map((w) => w.code), ["jsonKeyPath"]);
});

test("an empty form names what is missing, in page order", () => {
  const form = deriveConnectForm(input({}));
  assert.equal(form.gatewayError, "required");
  assert.deepEqual(form.blocking, ["gatewayUrl", "sellers", "perCall", "perSession", "tokens"]);
  assert.equal(form.settings, null);
  assert.deepEqual(form.warnings, []);
  assert.ok(form.missingSellers && form.missingAssets && form.missingLimits);
});

test("opt-outs let the setup start, with their warnings", () => {
  const form = deriveConnectForm(
    input({ gatewayUrl: "https://gw.example.com/mcp" }, { shared: { ...INITIAL_SHARED, keyPath: "/home/me/agent.pem", allowAnySeller: true, allowUnlimitedBudget: true } }),
  );
  assert.deepEqual(form.blocking, []);
  assert.ok(form.settings);
  assert.equal(form.optOuts, 2);
  assert.deepEqual(form.warnings.map((w) => w.code).sort(), ["noLimitOptedOut", "noSellersOptedOut", "noTokensOptedOut"]);
});

test("sellers: account hashes pass, public keys wait for their conversion, contract packages block", () => {
  const key = `01${"11".repeat(32)}`;
  const entries = sellerEntries(`${SELLER}\n${key}, ${key}`);
  assert.equal(entries.length, 2);
  assert.deepEqual(sellerPublicKeys(entries), [key]);

  const pending = deriveConnectForm(input({ ...PRESET, sellers: key }));
  assert.ok(pending.sellersPending);
  assert.deepEqual(pending.blocking, ["sellersConverting"]);

  const converted = deriveConnectForm(input({ ...PRESET, sellers: key }, { conversions: new Map([[key, { hash: "ef".repeat(32) }]]) }));
  assert.deepEqual(converted.allowedPayTo, [`00${"ef".repeat(32)}`]);
  assert.deepEqual(converted.blocking, []);

  const contract = deriveConnectForm(input({ ...PRESET, sellers: `hash-${"ab".repeat(32)}` }));
  assert.equal(contract.sellersError, CONTRACT_SELLER_ERROR);
  assert.deepEqual(contract.blocking, ["sellers"]);
});

test("amounts, decimals, the key file and the pin file block with their own field", () => {
  assert.deepEqual(deriveConnectForm(input({ ...PRESET, perCall: "abc" })).blocking, ["perCall"]);
  assert.deepEqual(deriveConnectForm(input({ ...PRESET, session: "0" })).blocking, ["perSession"]);
  const decimals = deriveConnectForm(input({ ...PRESET, decimals: "19" }));
  assert.deepEqual(decimals.blocking, ["decimals"]);
  assert.equal(decimals.decimals, 9);
  const noKey = deriveConnectForm(input(PRESET, { shared: { ...INITIAL_SHARED, keyPath: " " } }));
  assert.equal(noKey.keyError, "required");
  assert.deepEqual(noKey.blocking, ["keyFile"]);
  const pins = deriveConnectForm(input(PRESET, { shared: { ...INITIAL_SHARED, toolPins: "a\nb" } }));
  assert.equal(pins.pinsError, "oneLine");
  const badToken = deriveConnectForm(input({ ...PRESET, assets: "nope" }));
  assert.match(badToken.assetsError ?? "", /^nope: /);
  assert.deepEqual(badToken.blocking, ["tokens"]);
});

test("token notes: a mainnet token on testnet, and two tokens make the session limit per token", () => {
  const mainnet = deriveConnectForm(input({ ...PRESET, assets: OFFICIAL_WCSPR["casper:casper"] }));
  assert.deepEqual(mainnet.otherNetworkAssets, [OFFICIAL_WCSPR["casper:casper"]]);
  const two = deriveConnectForm(input({ ...PRESET, assets: `${OFFICIAL_WCSPR["casper:casper-test"]}\n${TOKEN}` }));
  assert.ok(two.warnings.some((w) => w.code === "sessionPerToken"));
});

test("every field has an input id; the key file, decimals and pin file wait behind the setup details", () => {
  const fields: MissingField[] = ["gatewayUrl", "keyFile", "sellers", "sellersConverting", "perCall", "perSession", "tokens", "decimals", "pins"];
  for (const f of fields) assert.match(FIELD_INPUT_ID[f], /^[a-z-]+$/, f);
  assert.deepEqual([...FIELD_IN_DETAILS].sort(), ["decimals", "keyFile", "pins"]);
  for (const id of ["key-path", "decimals", "tool-pins", "opt-any-seller", "opt-unlimited"]) assert.ok(DETAILS_INPUT_IDS.has(id), id);
  for (const id of ["gateway-url", "sellers", "assets", "per-call", "session"]) assert.ok(!DETAILS_INPUT_IDS.has(id), id);
  const codes: ConnectWarningCode[] = [
    "noSellers",
    "noSellersOptedOut",
    "noTokens",
    "noTokensOptedOut",
    "noLimit",
    "noLimitOptedOut",
    "perCallOverSession",
    "sessionPerToken",
    "sessionAnyToken",
    "mainnet",
    "localHttp",
    "jsonKeyPath",
    "keyPathRelative",
    "pinPathRelative",
  ];
  const known = new Set([...fields.map((f) => FIELD_INPUT_ID[f]), ...DETAILS_INPUT_IDS]);
  for (const code of codes) {
    const id = WARNING_INPUT_ID[code];
    if (id !== null) assert.ok(known.has(id), code);
  }
  assert.equal(WARNING_INPUT_ID.mainnet, null);
  assert.ok(isSetupOutput("json") && !isSetupOutput("yaml"));
  assert.deepEqual(splitList(" a, b\nb  c "), ["a", "b", "c"]);
});
