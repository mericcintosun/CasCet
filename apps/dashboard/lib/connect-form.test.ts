import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { KeyConversion } from "./casper/keys";
import { CONTRACT_SELLER_ERROR, EMPTY_LIMITS, gatewayQuote, readConnectStart, type ConnectWarningCode, type LimitValues } from "./connect-config";
import {
  CONNECT_STEPS,
  deriveConnectForm,
  FIELD_INPUT_ID,
  FIELD_STEP,
  INITIAL_SHARED,
  isConnectStep,
  isSetupOutput,
  nextStep,
  previousStep,
  sellerEntries,
  sellerPublicKeys,
  splitList,
  stepStates,
  WARNING_INPUT_ID,
  WARNING_STEP,
  warningsFor,
  type ConnectFormInput,
  type MissingField,
} from "./connect-form";
import { readGatewayPrices } from "./gateway-prices";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "./gateways";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const PRICES = readGatewayPrices(
  PUBLIC_TEST_GATEWAY,
  fixture("public-test-gateway.x402.json"),
  fixture("public-test-gateway.pricing.json"),
  new Date("2026-12-11T02:00:00Z"),
)!;
const QUOTE = gatewayQuote(PUBLIC_TEST_GATEWAY, PRICES)!;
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
  const ctx = { prefillUnchecked: false, quote: QUOTE };
  assert.deepEqual(stepStates(form, { ...ctx, output: "claude" }), { gateway: "ready", key: "ready", limits: "ready", tokens: "ready", client: "ready" });
  assert.equal(stepStates(form, { ...ctx, output: "json" }).key, "warning");
  assert.equal(stepStates(form, { ...ctx, output: "claude", prefillUnchecked: true }).gateway, "warning");
});

test("an empty form names what is missing, in step order, and each missing field marks its step", () => {
  const form = deriveConnectForm(input({}));
  assert.equal(form.gatewayError, "required");
  assert.deepEqual(form.blocking, ["gatewayUrl", "sellers", "perCall", "perSession", "tokens"]);
  assert.equal(form.settings, null);
  assert.deepEqual(form.warnings, []);
  assert.ok(form.missingSellers && form.missingAssets && form.missingLimits);
  assert.deepEqual(stepStates(form, { output: "claude", prefillUnchecked: false, quote: null }), {
    gateway: "missing",
    key: "ready",
    limits: "missing",
    tokens: "missing",
    client: "ready",
  });
});

test("opt-outs let the setup start, and their warnings mark the steps they belong to", () => {
  const form = deriveConnectForm(
    input({ gatewayUrl: "https://gw.example.com/mcp" }, { shared: { ...INITIAL_SHARED, keyPath: "/home/me/agent.pem", allowAnySeller: true, allowUnlimitedBudget: true } }),
  );
  assert.deepEqual(form.blocking, []);
  assert.ok(form.settings);
  assert.equal(form.optOuts, 2);
  assert.deepEqual(form.warnings.map((w) => w.code).sort(), ["noLimitOptedOut", "noSellersOptedOut", "noTokensOptedOut"]);
  const states = stepStates(form, { output: "json", prefillUnchecked: false, quote: null });
  assert.equal(states.limits, "warning");
  assert.equal(states.tokens, "warning");
  assert.equal(states.key, "ready");
});

test("sellers: account hashes pass, public keys wait for their conversion, contract packages block", () => {
  const key = `01${"11".repeat(32)}`;
  const entries = sellerEntries(`${SELLER}\n${key}, ${key}`);
  assert.equal(entries.length, 2);
  assert.deepEqual(sellerPublicKeys(entries), [key]);

  const pending = deriveConnectForm(input({ ...PRESET, sellers: key }));
  assert.ok(pending.sellersPending);
  assert.deepEqual(pending.blocking, ["sellersConverting"]);
  assert.equal(stepStates(pending, { output: "claude", prefillUnchecked: false, quote: QUOTE }).limits, "pending");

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
  assert.equal(stepStates(pins, { output: "claude", prefillUnchecked: false, quote: QUOTE }).client, "missing");
  const badToken = deriveConnectForm(input({ ...PRESET, assets: "nope" }));
  assert.match(badToken.assetsError ?? "", /^nope: /);
  assert.deepEqual(badToken.blocking, ["tokens"]);
});

test("token notes: a mainnet token on testnet, a token the gateway does not take, other decimals", () => {
  const mainnet = deriveConnectForm(input({ ...PRESET, assets: OFFICIAL_WCSPR["casper:casper"] }));
  assert.deepEqual(mainnet.otherNetworkAssets, [OFFICIAL_WCSPR["casper:casper"]]);
  assert.equal(stepStates(mainnet, { output: "claude", prefillUnchecked: false, quote: null }).tokens, "warning");
  const unknown = deriveConnectForm(input({ ...PRESET, assets: TOKEN }));
  assert.equal(stepStates(unknown, { output: "claude", prefillUnchecked: false, quote: QUOTE }).tokens, "warning");
  assert.equal(stepStates(unknown, { output: "claude", prefillUnchecked: false, quote: null }).tokens, "ready");
  const sixDecimals = deriveConnectForm(input({ ...PRESET, decimals: "6" }));
  assert.equal(stepStates(sixDecimals, { output: "claude", prefillUnchecked: false, quote: QUOTE }).tokens, "warning");
  // Two tokens: the session limit is per token, a warning fixed in the Tokens step.
  const two = deriveConnectForm(input({ ...PRESET, assets: `${OFFICIAL_WCSPR["casper:casper-test"]}\n${TOKEN}` }));
  assert.ok(two.warnings.some((w) => w.code === "sessionPerToken"));
  assert.equal(stepStates(two, { output: "claude", prefillUnchecked: false, quote: null }).tokens, "warning");
});

test("steps run in order, every field and warning has a step, and every field an input id", () => {
  assert.deepEqual([...CONNECT_STEPS], ["gateway", "key", "limits", "tokens", "client"]);
  assert.equal(nextStep("gateway"), "key");
  assert.equal(nextStep("client"), null);
  assert.equal(previousStep("gateway"), null);
  assert.equal(previousStep("tokens"), "limits");
  const fields: MissingField[] = ["gatewayUrl", "keyFile", "sellers", "sellersConverting", "perCall", "perSession", "tokens", "decimals", "pins"];
  for (const f of fields) {
    assert.ok(isConnectStep(FIELD_STEP[f]), f);
    assert.match(FIELD_INPUT_ID[f], /^[a-z-]+$/, f);
  }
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
  for (const code of codes) assert.ok(isConnectStep(WARNING_STEP[code]), code);
  assert.ok(isSetupOutput("json") && !isSetupOutput("yaml"));
  assert.deepEqual(splitList(" a, b\nb  c "), ["a", "b", "c"]);

  // A warning's "go to" link lands in a control of the step the warning names: a field, or an opt-out switch.
  const inputStep = new Map<string, string>([
    ...fields.map((f) => [FIELD_INPUT_ID[f], FIELD_STEP[f]] as const),
    ["opt-any-seller", "limits"],
    ["opt-unlimited", "limits"],
  ]);
  for (const code of codes) {
    const id = WARNING_INPUT_ID[code];
    if (id !== null) assert.equal(inputStep.get(id), WARNING_STEP[code], code);
  }
  assert.equal(WARNING_INPUT_ID.mainnet, null);
});
