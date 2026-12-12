import { test } from "node:test";
import assert from "node:assert/strict";
import { cascetConfigSchema } from "@cascet/core";
import { CONTRACT_PAYEE_UNSUPPORTED, parsePayeeInput, resolvePayTo } from "../casper/keys";
import { sell as enSell } from "../i18n/en/sell";
import { sell as trSell } from "../i18n/tr/sell";
import { CX402_HASH, initialSetupForm, type LiveRates, type SetupForm } from "./setup";
import { checkSetup, fieldOfPath, issueOfField, toolIssueOf } from "./setup-check";

const LIVE: LiveRates = { asOf: "2026-12-11T00:59:13.181Z", tokensPerUsd: { [CX402_HASH]: "50" } };
const PAY_TO = `00${"ab".repeat(32)}`;
const ED25519_KEY = "01dd710d5083920b20c706a92d742c7bf9162d09c96fa373bd0a67b0bf51d3f183";

/** The form as it opens with live rates, with some fields changed. */
const form = (patch: Partial<SetupForm> = {}): SetupForm => ({ ...initialSetupForm(LIVE), ...patch });
/** The form checked as the page checks it: the payee is what the pay-to field holds. */
const check = (f: SetupForm, t = enSell.wizard) => checkSetup(f, resolvePayTo(parsePayeeInput(f.payTo)), t);
const paths = (f: SetupForm) => check(f).issues.map((issue) => issue.path);

test("the form as it opens has one thing to fix: who gets paid", () => {
  const { issues, asset, tokensPerUsd } = check(form());
  assert.deepEqual(issues, [
    { path: "payTo", message: "enter the seller's account hash (00 + 64 hex), or paste a public key to convert it", en: true },
  ]);
  assert.deepEqual(asset, { ok: true, hash: CX402_HASH });
  assert.equal(tokensPerUsd, 50);
});

test("without live rates the rate is asked for too, in the page's language", () => {
  const opened = initialSetupForm(null);
  assert.deepEqual(check(opened).issues.map((issue) => issue.path), ["payTo", "asset.tokensPerUsd"]);
  assert.deepEqual(check(opened).issues[1], { path: "asset.tokensPerUsd", message: enSell.wizard.issues.rateEmpty, en: false });
  assert.equal(check(opened, trSell.wizard).issues[1]!.message, trSell.wizard.issues.rateEmpty);
  assert.equal(check(opened).tokensPerUsd, null);
});

test("with an account hash the form is valid, and its file is the config the gateway's schema accepts", () => {
  const { issues, json } = check(form({ payTo: PAY_TO }));
  assert.deepEqual(issues, []);
  const config = JSON.parse(json);
  assert.equal(cascetConfigSchema.safeParse(config).success, true);
  assert.equal(config.payTo, PAY_TO);
  assert.equal(config.asset.packageHash, `hash-${CX402_HASH}`);
  assert.equal(config.asset.tokensPerUsd, 50);
  // Two spaces, as the file is saved and shown.
  assert.equal(json, JSON.stringify(config, null, 2));
});

test("a payee that cannot be paid is named with the key parser's own English text, and never reaches the file", () => {
  const contract = check(form({ payTo: `hash-${"cd".repeat(32)}` }));
  assert.deepEqual(contract.issues, [
    { path: "payTo", message: `${CONTRACT_PAYEE_UNSUPPORTED}. Enter the account hash that should receive the payments.`, en: true },
  ]);
  assert.equal(JSON.parse(contract.json).payTo, "");
  // A public key waits for its conversion; until then the file holds no payee (finding M01).
  const pending = check(form({ payTo: ED25519_KEY }));
  assert.deepEqual(pending.issues, [{ path: "payTo", message: "converting the public key…", en: true }]);
  assert.equal(JSON.parse(pending.json).payTo, "");
  // Once converted, the account hash is the payee.
  const converted = checkSetup(form({ payTo: ED25519_KEY }), resolvePayTo(parsePayeeInput(ED25519_KEY), { hash: "ab".repeat(32) }), enSell.wizard);
  assert.deepEqual(converted.issues, []);
  assert.equal(JSON.parse(converted.json).payTo, PAY_TO);
});

test("the form's own checks come first and explain each field in the page's language", () => {
  const bad = form({
    payTo: PAY_TO,
    port: "70000",
    publicUrl: "http://mcp.example.com/path",
    assetPackageHash: "",
    assetDecimals: "99",
    tokensPerUsd: "abc",
    freeTools: "my_tool, ping",
    tools: [
      { name: "my_tool", price: "$0.01", description: "" },
      { name: " my_tool ", price: "$0.02", description: "" },
    ],
  });
  for (const t of [enSell.wizard, trSell.wizard]) {
    assert.deepEqual(check(bad, t).issues, [
      { path: "asset.packageHash", message: t.issues.assetEmpty, en: false },
      { path: "asset.tokensPerUsd", message: t.issues.rateInvalid.replace("{example}", "585"), en: false },
      { path: "port", message: t.issues.port.replace("{min}", "1").replace("{max}", "65535"), en: false },
      { path: "publicUrl", message: t.address.errors.notOrigin, en: false },
      { path: "asset.decimals", message: t.issues.decimals.replace("{min}", "0").replace("{max}", "18"), en: false },
      { path: "pricing.tools.my_tool", message: t.issues.duplicate, en: false },
      { path: "pricing.freeTools", message: t.issues.pricedAndFree.replace("{name}", "my_tool"), en: false },
    ]);
  }
  // No placeholder is left unfilled.
  for (const issue of [...check(bad).issues, ...check(bad, trSell.wizard).issues]) assert.doesNotMatch(issue.message, /\{\w+\}/);
});

test("each own check has its limits", () => {
  assert.deepEqual(paths(form({ payTo: PAY_TO, port: "1" })), []);
  assert.deepEqual(paths(form({ payTo: PAY_TO, port: "65535" })), []);
  for (const port of ["0", "65536", "", "80a", "-1"]) assert.deepEqual(paths(form({ payTo: PAY_TO, port })), ["port"], port);
  assert.deepEqual(paths(form({ payTo: PAY_TO, assetDecimals: "0" })), []);
  assert.deepEqual(paths(form({ payTo: PAY_TO, assetDecimals: "18" })), []);
  for (const assetDecimals of ["19", "", "x"]) assert.deepEqual(paths(form({ payTo: PAY_TO, assetDecimals })), ["asset.decimals"], assetDecimals);
  // An empty public URL is not an issue (the buyer link waits for it); a refused one is, with its reason.
  assert.deepEqual(paths(form({ payTo: PAY_TO, publicUrl: "  " })), []);
  assert.deepEqual(paths(form({ payTo: PAY_TO, publicUrl: "https://mcp.example.com" })), []);
  assert.equal(check(form({ payTo: PAY_TO, publicUrl: "http://mcp.example.com" })).issues[0]!.message, enSell.wizard.address.errors.notHttps);
  // A malformed token hash is the parser's English text; an empty one is the form's own.
  assert.deepEqual(check(form({ payTo: PAY_TO, assetPackageHash: "nonsense" })).issues, [
    { path: "asset.packageHash", message: 'expected a CEP-18 contract package hash: 64 hex characters, optionally prefixed with "hash-"', en: true },
  ]);
});

test("the gateway's schema adds what the form's own checks did not name, once per path", () => {
  const bad = form({ payTo: "", facilitatorUrl: "nope", defaultPrice: "free", upstreamKind: "http", url: "nope" });
  const { issues } = check(bad);
  // payTo is empty in the config too, but the form already named it: the schema's line for it is dropped.
  assert.deepEqual(issues.map((issue) => issue.path), ["payTo", "upstream.url", "facilitator.url", "pricing.default.price"]);
  assert.equal(issues.filter((issue) => issue.path === "payTo").length, 1);
  for (const issue of issues) assert.equal(issue.en, true, issue.path);
  assert.equal(issues[3]!.message, 'price must look like "$0.001"');
});

test("every issue reaches the field it belongs to", () => {
  const bad = form({ payTo: "", facilitatorUrl: "nope", defaultPrice: "free", tokensPerUsd: "", port: "x", assetDecimals: "x", assetPackageHash: "x", publicUrl: "x" });
  const { issues } = check(bad);
  for (const [field, path] of [
    ["pay-to", "payTo"],
    ["asset-hash", "asset.packageHash"],
    ["rate", "asset.tokensPerUsd"],
    ["port", "port"],
    ["public-url", "publicUrl"],
    ["asset-decimals", "asset.decimals"],
    ["fac-url", "facilitator.url"],
    ["default-price", "pricing.default.price"],
  ] as const) {
    assert.equal(issueOfField(issues, field)?.path, path, field);
  }
  // A field with nothing wrong shows nothing.
  assert.equal(issueOfField(issues, "srv-name"), null);
  assert.equal(issueOfField([], "pay-to"), null);
});

test("fieldOfPath knows every field of the form and nothing else", () => {
  assert.deepEqual(
    ["name", "upstream.command", "upstream.url", "port", "publicUrl", "payTo", "asset.packageHash", "asset.name", "asset.symbol", "asset.decimals", "asset.tokensPerUsd", "facilitator.url", "facilitator.apiKey", "pricing.default", "pricing.default.price"].map(fieldOfPath),
    ["srv-name", "srv-cmd", "srv-url", "port", "public-url", "pay-to", "asset-hash", "asset-name", "asset-symbol", "asset-decimals", "rate", "fac-url", "fac-key", "default-price", "default-price"],
  );
  // Lists are one field each.
  assert.equal(fieldOfPath("upstream.args"), "srv-args");
  assert.equal(fieldOfPath("upstream.args.0"), "srv-args");
  assert.equal(fieldOfPath("pricing.freeTools"), "free-tools");
  assert.equal(fieldOfPath("pricing.freeTools.1"), "free-tools");
  // A tool row shows its own issue (toolIssueOf); the rest belongs to no single field.
  for (const path of ["pricing.tools.my_tool", "pricing.tools.my_tool.price", "(root)", "upstream", "settlement.nodeUrl", "toString", "constructor"]) {
    assert.equal(fieldOfPath(path), null, path);
  }
});

test("a tool row shows its own issue: a name listed twice, or a price the gateway cannot read", () => {
  const unreadable = check(form({ payTo: PAY_TO, tools: [{ name: "my_tool", price: "free", description: "" }] })).issues;
  assert.deepEqual(unreadable, [{ path: "pricing.tools.my_tool.price", message: 'price must look like "$0.001"', en: true }]);
  assert.equal(toolIssueOf(unreadable, " my_tool ")?.path, "pricing.tools.my_tool.price");
  // Another tool whose name only starts the same way is not this tool; a row with no name has no issue.
  assert.equal(toolIssueOf(unreadable, "my"), null);
  assert.equal(toolIssueOf(unreadable, "my_tool_2"), null);
  assert.equal(toolIssueOf(unreadable, "  "), null);
  const twice = check(
    form({ payTo: PAY_TO, tools: [{ name: "a", price: "$0.01", description: "" }, { name: "a", price: "$0.01", description: "" }] }),
  ).issues;
  assert.deepEqual(toolIssueOf(twice, "a"), { path: "pricing.tools.a", message: enSell.wizard.issues.duplicate, en: false });
});
