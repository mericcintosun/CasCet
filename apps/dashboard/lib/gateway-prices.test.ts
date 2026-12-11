import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRICES_REVALIDATE_SECONDS,
  formatUnits,
  getGatewayPrices,
  pricingUrlOf,
  readGatewayPrices,
  type GatewayPrices,
} from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY as GATEWAY } from "./gateways";

/** Copies of the public test gateway's live documents of 2026-12-11. */
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const DISCOVERY_TEXT = fixture("public-test-gateway.x402.json");
const PRICING_TEXT = fixture("public-test-gateway.pricing.json");
const discovery = () => JSON.parse(DISCOVERY_TEXT);
const pricing = () => JSON.parse(PRICING_TEXT);
const FETCHED_AT = new Date("2026-12-11T12:00:00Z");
const WCSPR = GATEWAY.assets[0]!.hash;
const CX402 = GATEWAY.assets[1]!.hash;

const summary = (prices: GatewayPrices | null) =>
  prices?.tools.map((t) => [t.toolId, t.listed, t.usd, t.prices.map((p) => `${p.amount} ${p.symbol} @${p.perUsd}`)]);

test("formatUnits turns raw units into exact whole tokens", () => {
  assert.equal(formatUnits("5850000000", 9), "5.85");
  assert.equal(formatUnits("11700000000", 9), "11.7");
  assert.equal(formatUnits("1000000000", 9), "1");
  assert.equal(formatUnits("1", 9), "0.000000001");
  assert.equal(formatUnits("0", 9), "0");
  assert.equal(formatUnits(123n, 0), "123");
  assert.equal(formatUnits("123456789012345678901234567890", 18), "123456789012.34567890123456789");
});

test("the live documents give each tool its USD price and its price in both tokens", () => {
  const prices = readGatewayPrices(GATEWAY, discovery(), pricing(), FETCHED_AT);
  assert.ok(prices);
  assert.equal(prices.gatewayId, "public-test-gateway");
  assert.deepEqual(summary(prices), [
    ["get_cspr_market_data", true, "0.01", ["5.85 WCSPR @585", "0.5 CX402 @50"]],
    ["get_rwa_price", true, "0.02", ["11.7 WCSPR @585", "1 CX402 @50"]],
    ["get_defi_yields", true, "0.02", ["11.7 WCSPR @585", "1 CX402 @50"]],
  ]);
  const first = prices.tools[0]!.prices[0]!;
  assert.deepEqual(first, { asset: WCSPR, symbol: "WCSPR", decimals: 9, amountRaw: "5850000000", amount: "5.85", perUsd: "585" });
  // The date of the prices is the gateway's own timestamp.
  assert.equal(prices.asOf, new Date(discovery().items[0].lastUpdated).toISOString());
});

test("names and descriptions from the gateway never reach the result", () => {
  const text = JSON.stringify(readGatewayPrices(GATEWAY, discovery(), pricing(), FETCHED_AT));
  for (const item of discovery().items) {
    assert.ok(!text.includes(item.metadata.description), item.metadata.description);
    for (const accept of item.accepts) assert.ok(!text.includes(accept.extra.name), accept.extra.name);
  }
});

test("without /pricing the token amounts remain and the dollar values are null", () => {
  for (const missing of [null, undefined, "not json", { tools: "nope" }]) {
    const prices = readGatewayPrices(GATEWAY, discovery(), missing, FETCHED_AT);
    assert.deepEqual(summary(prices)?.[0], ["get_cspr_market_data", true, null, ["5.85 WCSPR @null", "0.5 CX402 @null"]]);
  }
});

test("anything the registry does not list is dropped, and a relabelled token is dropped", () => {
  const doc = discovery();
  const [market, rwa, yields] = doc.items;
  // A tool the registry does not list, and a known tool on another origin.
  doc.items.push({ ...market, resource: "https://cascet.mericcintosun.com/tools/drain_wallet" });
  rwa.resource = "https://evil.example/tools/get_rwa_price";
  // get_cspr_market_data: CasCet's token relabelled as WCSPR, plus a token the registry does not list.
  market.accepts[1].extra.symbol = "WCSPR";
  market.accepts.push({ ...market.accepts[0], asset: "ab".repeat(32) });
  // get_defi_yields: another seller, other decimals and a bad amount.
  yields.accepts = [
    { ...yields.accepts[0], payTo: `00${"cd".repeat(32)}` },
    { ...yields.accepts[1], extra: { ...yields.accepts[1].extra, decimals: "6" } },
    { ...yields.accepts[1], amount: "1e9" },
  ];
  const prices = readGatewayPrices(GATEWAY, doc, pricing(), FETCHED_AT);
  assert.deepEqual(summary(prices), [
    ["get_cspr_market_data", true, "0.01", ["5.85 WCSPR @585"]],
    ["get_rwa_price", false, null, []],
    ["get_defi_yields", true, "0.02", []],
  ]);
  assert.ok(!JSON.stringify(prices).includes("drain_wallet"));
});

test("a token hash with a hash- prefix or upper case still matches the registry", () => {
  const doc = discovery();
  doc.items[0].accepts[0].asset = `hash-${WCSPR.toUpperCase()}`;
  const prices = readGatewayPrices(GATEWAY, doc, pricing(), FETCHED_AT);
  assert.equal(prices?.tools[0]?.prices[0]?.asset, WCSPR);
  assert.equal(prices?.tools[0]?.prices[1]?.asset, CX402);
});

test("a gateway clock far in the future is not trusted for the date", () => {
  const doc = discovery();
  for (const item of doc.items) item.lastUpdated = "2030-01-01T00:00:00Z";
  assert.equal(readGatewayPrices(GATEWAY, doc, pricing(), FETCHED_AT)?.asOf, FETCHED_AT.toISOString());
});

test("a document that is not an x402 discovery document gives null", () => {
  for (const bad of [null, undefined, "x", [], {}, { items: "x" }]) {
    assert.equal(readGatewayPrices(GATEWAY, bad, pricing(), FETCHED_AT), null);
  }
});

/** A fetch that answers from a table, recording each request. */
function fakeFetch(routes: Record<string, () => Response | Promise<Response>>) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const route = routes[url];
    if (!route) throw new TypeError("fetch failed");
    return route();
  }) as typeof fetch;
  return { fn, calls };
}

const ok = (text: string) => () => new Response(text, { status: 200, headers: { "content-type": "application/json" } });

test("getGatewayPrices reads both documents with a timeout and a Next revalidate", async () => {
  const { fn, calls } = fakeFetch({ [GATEWAY.discoveryUrl]: ok(DISCOVERY_TEXT), [pricingUrlOf(GATEWAY)]: ok(PRICING_TEXT) });
  const prices = await getGatewayPrices(GATEWAY, { fetch: fn, now: () => FETCHED_AT });
  assert.equal(prices?.tools[0]?.usd, "0.01");
  assert.deepEqual(calls.map((c) => c.url).sort(), [GATEWAY.discoveryUrl, "https://cascet.mericcintosun.com/pricing"].sort());
  for (const { init } of calls) {
    assert.ok(init?.signal instanceof AbortSignal);
    const revalidate = init?.next?.revalidate;
    assert.equal(revalidate, PRICES_REVALIDATE_SECONDS);
    assert.ok(typeof revalidate === "number" && revalidate >= 60 && revalidate <= 300);
  }
});

test("a down, slow or broken gateway gives null and never throws", async () => {
  const timeout = () => Promise.reject(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
  const cases: Array<Record<string, () => Response | Promise<Response>>> = [
    {},
    { [GATEWAY.discoveryUrl]: timeout, [pricingUrlOf(GATEWAY)]: timeout },
    { [GATEWAY.discoveryUrl]: () => new Response("upstream down", { status: 502 }) },
    { [GATEWAY.discoveryUrl]: () => new Response(null, { status: 308, headers: { location: "https://evil.example/" } }) },
    { [GATEWAY.discoveryUrl]: ok("{not json") },
    { [GATEWAY.discoveryUrl]: ok("x".repeat(600_000)) },
  ];
  for (const routes of cases) {
    assert.equal(await getGatewayPrices(GATEWAY, { fetch: fakeFetch(routes).fn }), null);
  }
  const throwing = (() => {
    throw new Error("sync failure");
  }) as unknown as typeof fetch;
  assert.equal(await getGatewayPrices(GATEWAY, { fetch: throwing }), null);
});

test("a gateway that never answers gives null within the timeout, even when the fetch ignores its signal", async () => {
  // Next drops `signal` when it refetches a stale cache entry, so the fetch here never settles on its own.
  const hanging = (() => new Promise<Response>(() => undefined)) as typeof fetch;
  // Headers arrive, then the body never ends.
  const endless = () => new Response(new ReadableStream({ start() {} }), { status: 200 });
  const endlessFetch = fakeFetch({ [GATEWAY.discoveryUrl]: endless, [pricingUrlOf(GATEWAY)]: endless }).fn;
  for (const fn of [hanging, endlessFetch]) {
    const started = Date.now();
    assert.equal(await getGatewayPrices(GATEWAY, { fetch: fn, timeoutMs: 50 }), null);
    assert.ok(Date.now() - started < 2_000, `took ${Date.now() - started} ms`);
  }
});

test("a body announced as too large is not read", async () => {
  // The stream never ends: reading it would wait for the whole timeout.
  const huge = () => new Response(new ReadableStream({ start() {} }), { status: 200, headers: { "content-length": "600000" } });
  const started = Date.now();
  assert.equal(await getGatewayPrices(GATEWAY, { fetch: fakeFetch({ [GATEWAY.discoveryUrl]: huge }).fn, timeoutMs: 5_000 }), null);
  assert.ok(Date.now() - started < 2_000, `took ${Date.now() - started} ms`);
});

test("when only /pricing fails, the token amounts still come through", async () => {
  const { fn } = fakeFetch({ [GATEWAY.discoveryUrl]: ok(DISCOVERY_TEXT) });
  const prices = await getGatewayPrices(GATEWAY, { fetch: fn, now: () => FETCHED_AT });
  assert.deepEqual(summary(prices)?.[1], ["get_rwa_price", true, null, ["11.7 WCSPR @null", "1 CX402 @null"]]);
});
