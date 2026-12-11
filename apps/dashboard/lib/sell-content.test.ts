import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cascetConfigSchema, usdPriceToTokenUnits } from "@cascet/core";
import { CLI_VERSION } from "./connect-config";
import { OFFICIAL_WCSPR } from "./gateways";
import {
  BANNED_PHRASES,
  CSPRUSD_LINE,
  FEE_LINE,
  PARTNER_CONTACT,
  PARTNER_COUNT_TEXT,
  SECURITY_POLICY_URL,
  SITE_ROUTES,
  STATUS_LINE,
} from "./site";
import * as content from "./sell-content";

const { APPLY_ID, DIY_ID, FAQ, OFFER, PAYMENT_FACTS, PRICE_EXCERPT, SELL_STATUS, STEPS, WRAP_COMMAND, plainText } = content;

/** Every string reachable from a module's exports (constants, arrays, objects). */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** A cascet.config.json around the excerpt: the official test Wrapped CSPR at the public test gateway's rate. */
function configWith(excerpt: string): unknown {
  const { pricing } = JSON.parse(`{${excerpt}}`) as { pricing: unknown };
  return {
    name: "my-paid-mcp",
    upstream: { type: "stdio", command: "node", args: ["./server.js"] },
    network: "casper:casper-test",
    payTo: `00${"ab".repeat(32)}`,
    asset: {
      packageHash: `hash-${OFFICIAL_WCSPR["casper:casper-test"]}`,
      name: "Wrapped CSPR",
      symbol: "WCSPR",
      decimals: 9,
      tokensPerUsd: 585,
    },
    facilitator: { url: "https://x402-facilitator.cspr.cloud" },
    pricing,
  };
}

test("the config excerpt is six lines that price one tool at $0.02 a call", () => {
  assert.equal(PRICE_EXCERPT.split("\n").length, 6);
  const { pricing } = JSON.parse(`{${PRICE_EXCERPT}}`) as { pricing: { tools: Record<string, { price: string }> } };
  assert.deepEqual(Object.values(pricing.tools), [{ price: "$0.02" }]);
});

test("the config excerpt parses with @cascet/core's gateway config schema", () => {
  const parsed = cascetConfigSchema.safeParse(configWith(PRICE_EXCERPT));
  assert.ok(parsed.success, JSON.stringify(parsed.error?.issues));
  assert.deepEqual(Object.keys(parsed.data.pricing.tools), ["search"]);
  assert.deepEqual(parsed.data.pricing.freeTools, ["list_topics"]);
  // At the public test gateway's 585 test WCSPR per dollar, $0.02 is 11.7 WCSPR, as on its own tools.
  assert.equal(usdPriceToTokenUnits(parsed.data.pricing.tools.search!.price, parsed.data.asset), 11_700_000_000n);
});

test("the schema check is real: a token price in the excerpt would not parse", () => {
  const parsed = cascetConfigSchema.safeParse(configWith(PRICE_EXCERPT.replace('"$0.02"', '"11.7 WCSPR"')));
  assert.equal(parsed.success, false);
});

test("the Wrap step shows the pinned CLI release", () => {
  assert.equal(WRAP_COMMAND, `npx @cascet/cli@${CLI_VERSION} wrap`);
  assert.deepEqual(
    STEPS.map((step) => step.title),
    ["Wrap", "Price", "Get paid"],
  );
});

test("no text of /sell uses a banned phrase or names a token WCSPR", () => {
  const texts = strings(content);
  assert.ok(texts.length > 40, "the scan found the copy");
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) {
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    }
    // The page names the official token "Wrapped CSPR"; the bare symbol WCSPR only appears in configs.
    assert.doesNotMatch(text, /\bWCSPR\b/, text);
    assert.doesNotMatch(text, /\breal\b/i, text);
    // "audited" only in the question that answers "No."
    if (/\baudited\b/i.test(text)) assert.equal(text, "Is CasCet audited?");
  }
});

test("the header button that scrolls to the offer is not labelled like the button that opens the contact", () => {
  assert.equal(content.APPLY_BUTTON_LABEL, "See the partner offer");
  assert.notEqual(content.APPLY_BUTTON_LABEL, PARTNER_CONTACT.label);
});

test("the status line is the site's, with the token, and says mainnet is planned", () => {
  assert.equal(SELL_STATUS, `${STATUS_LINE}, paid in official Wrapped CSPR`);
  assert.match(SELL_STATUS, /Mainnet planned for January 2027/);
});

test("the cost section uses the approved fee and csprUSD lines, and scopes the network fee to Wrapped CSPR", () => {
  const facts = new Map(PAYMENT_FACTS.map((fact) => [fact.term, plainText(fact.detail)]));
  assert.equal(facts.get("CasCet's fee"), FEE_LINE);
  assert.ok(facts.get("Dollar stablecoin")?.includes(CSPRUSD_LINE));
  assert.match(facts.get("Network fee") ?? "", /^Each payment in Wrapped CSPR also has a Casper network fee of about 1\.1 to 1\.5 CSPR\./);
  assert.match(facts.get("Network fee") ?? "", /not the buyer/);
});

test("the offer names the partner count from lib/site.ts", () => {
  const count = PARTNER_COUNT_TEXT.trim();
  const expected = count
    ? `${count[0]!.toUpperCase()}${count.slice(1)} teams whose data or AI tools agents call again and again.`
    : "Teams whose data or AI tools agents call again and again.";
  assert.equal(plainText(OFFER[0]!.detail), expected);
  assert.deepEqual(
    OFFER.map((row) => row.term),
    ["For", "You get", "We ask for", "Goal of the first call"],
  );
});

test("Before you decide has seven answers, and the sales answer says who can read the log of paid calls", () => {
  assert.equal(FAQ.length, 7);
  assert.equal(new Set(FAQ.map((item) => item.id)).size, 7);
  const sales = FAQ.find((item) => item.id === "sales");
  assert.ok(sales);
  assert.equal(
    plainText(sales.answer),
    "Every payment is a public Casper transaction, so anyone can see payments to your account. Your gateway also keeps a log of paid calls: buyer account, tool, amount, time and transaction. With @cascet/cli 0.1.1, anyone who can reach your gateway can read it at /receipts: there is no login yet. See the code that serves it.",
  );
  // The answer describes the release every command pins: when the pin moves, this answer has to be checked again.
  assert.ok(plainText(sales.answer).includes(`@cascet/cli ${CLI_VERSION},`));
  assert.ok(sales.answer.some((part) => typeof part !== "string" && part.href === content.GATEWAY_RECEIPTS_CODE_URL));
  assert.equal(content.GATEWAY_RECEIPTS_CODE_URL, `https://github.com/mericcintosun/CasCet/blob/v${CLI_VERSION}/packages/gateway/src/server.ts#L1176`);
  const audit = FAQ.find((item) => item.id === "audit");
  assert.ok(audit && plainText(audit.answer).startsWith("No. "));
  assert.match(plainText(audit.answer), /internal reviews only: no external audit has been done, and none is planned\./);
  assert.ok(audit.answer.some((part) => typeof part !== "string" && part.href === SECURITY_POLICY_URL));
});

test("every link is a page of the site or an https URL", () => {
  const routes: readonly string[] = SITE_ROUTES;
  const links = [...OFFER, ...PAYMENT_FACTS].flatMap((fact) => fact.detail).concat(FAQ.flatMap((item) => item.answer));
  const hrefs = links.flatMap((part) => (typeof part === "string" ? [] : [part.href]));
  assert.ok(hrefs.length >= 3);
  for (const href of hrefs) {
    if (href.startsWith("/")) assert.ok(routes.includes(href.split("#")[0]!), href);
    else assert.equal(new URL(href).protocol, "https:", href);
  }
});

test("the anchors keep the page contract: /build redirects to #do-it-yourself, partners go to #apply", () => {
  assert.equal(DIY_ID, "do-it-yourself");
  assert.equal(APPLY_ID, "apply");
  const nextConfig = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.ok(nextConfig.includes(`{ source: "/build", destination: "/sell#${DIY_ID}" }`));
});
