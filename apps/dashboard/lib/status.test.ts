import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NODE_URL } from "./casper/constants";
import { PUBLIC_TEST_GATEWAY, type GatewayFeePayer } from "./gateways";
import {
  CHECK_IDS,
  CHECK_INFO,
  FEE_PAYER_DOWN_MOTES,
  FEE_PAYER_UP_MOTES,
  STATUS_FEE_PAYER,
  STATUS_GATEWAY_URL,
  STATUS_NETWORK,
  STATUS_NODE_URL,
  checkGateway,
  createStatusCache,
  formatCspr,
  judgeFeePayer,
  overallOf,
  readBalance,
  readDiscovery,
  readFeePayerList,
  readMcp,
  readPaywall,
  readSupported,
  readUpstream,
  summarize,
  type CheckOptions,
  type CheckState,
  type Probe,
  type StatusReport,
} from "./status";

const ORIGIN = "https://gateway.example";
const FACILITATOR = "https://facilitator.example";
const NODE = "https://node.example/rpc";

/** The fee payer of CasCet's self-hosted facilitator: the initiator of the public test gateway's settles on chain. */
const SELF_HOSTED_FEE_PAYER = "0126065e53ea62cb513c3d8712d0ced9a65424bbc5b277569f86dc76e3b34ab08c";
/** The hosted CSPR.cloud facilitator's signers, by account hash. */
const TESTNET_FEE_PAYER = "81d557c9dcaadea97c34d79bf7b6af07aa9d760e5dd1aabf78a45fb39e072c3a";
const MAINNET_FEE_PAYER = "d8af1dc245e14a56157c171c614eb099d8aa7ea69f485fe6d48719123c90b033";

/** A gateway settled by a hosted facilitator on FACILITATOR, which names its fee payers in /supported. */
const HOSTED: GatewayFeePayer = { kind: "facilitator", facilitator: "the hosted CSPR.cloud facilitator", url: FACILITATOR };

/** GET https://x402-facilitator.cspr.cloud/supported, recorded 2026-12-11: one signer list for every Casper network. */
const SUPPORTED_NOW: unknown = JSON.parse(readFileSync(new URL("./fixtures/hosted-facilitator.supported.json", import.meta.url), "utf8"));
/** The same endpoint's earlier format, recorded 2026-11-01 (tools/e2e/src/demo-matrix.test.ts): one fee payer per network. */
const SUPPORTED_EARLIER = {
  kinds: [
    { x402Version: 2, scheme: "exact", network: "casper:casper", extra: { feePayer: MAINNET_FEE_PAYER } },
    { x402Version: 2, scheme: "exact", network: "casper:casper-test", extra: { feePayer: TESTNET_FEE_PAYER } },
  ],
  extensions: [],
  signers: { "casper:*": [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER] },
};

/** A Casper 2.0 node's query_balance answer, as the repo's e2e tests record it. */
const balanceReply = (motes: string) => ({ jsonrpc: "2.0", id: 1, result: { api_version: "2.0.0", balance: motes } });
/** A JSON-RPC error answer. The check reads any error as "no balance here", whatever its code and text. */
const rpcError = { jsonrpc: "2.0", id: 1, error: { code: -32003, message: "Query failed" } };

/**
 * A node route whose testnet main purses are `purses` (account hash or public
 * key → motes); any other account gets an error.
 */
function nodeWith(purses: Record<string, string>) {
  return (init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as {
      method?: unknown;
      params?: { purse_identifier?: { main_purse_under_account_hash?: string; main_purse_under_public_key?: string } };
    };
    const purse = request.params?.purse_identifier;
    const account = purse?.main_purse_under_public_key ?? purse?.main_purse_under_account_hash?.replace(/^account-hash-/, "") ?? "";
    const motes = request.method === "query_balance" && Object.hasOwn(purses, account) ? purses[account] : undefined;
    return Response.json(motes === undefined ? rpcError : balanceReply(motes));
  };
}

const answer = (status: number, body: unknown, headers: Record<string, string> = {}): Probe => ({
  ok: true,
  status,
  header: (name) => headers[name.toLowerCase()] ?? null,
  body: typeof body === "string" ? body : JSON.stringify(body),
  latencyMs: 12,
});

const option = (symbol: unknown, network: unknown = "casper:casper-test") => ({
  scheme: "exact",
  network,
  amount: "1",
  extra: { symbol },
});

const discoveryDoc = (items: unknown[]) => ({ x402Version: 2, items });
const tool = (name: string, accepts: unknown[] = [option("WCSPR"), option("CX402")], origin = ORIGIN) => ({
  resource: `${origin}/tools/${name}`,
  accepts,
});

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");
const paymentRequired = base64({ x402Version: 2, accepts: [option("WCSPR"), option("CX402")] });
const initializeReply = {
  jsonrpc: "2.0",
  id: 1,
  result: { protocolVersion: "2025-06-18", serverInfo: { name: "defi (via CasCet)", version: "0.1.1" } },
};
const healthy = { status: "ok", upstream: { state: "connected", tools: { priced: 3, free: 0 } } };

test("every check has a label, a request and a meaning", () => {
  for (const id of CHECK_IDS) {
    assert.ok(CHECK_INFO[id].label && CHECK_INFO[id].request && CHECK_INFO[id].meaning, id);
  }
});

test("readDiscovery reads the version, the tool count, the tokens and a tool route on the gateway", () => {
  const r = readDiscovery(answer(200, discoveryDoc([tool("get_price"), tool("get_yields"), tool("get_rwa")])), ORIGIN);
  assert.equal(r.state, "up");
  assert.equal(r.detail, "x402 version 2, 3 paid tools listed");
  assert.deepEqual(
    { v: r.x402Version, n: r.paidTools, tokens: r.tokens, networks: r.networks, path: r.paidToolPath },
    { v: 2, n: 3, tokens: ["WCSPR", "CX402"], networks: ["casper:casper-test"], path: "/tools/get_price" },
  );
  assert.equal(readDiscovery(answer(200, discoveryDoc([tool("one")])), ORIGIN).detail, "x402 version 2, 1 paid tool listed");
});

test("readDiscovery never hands out a tool route on another host, or a path that is not a tool route", () => {
  const foreign = readDiscovery(answer(200, discoveryDoc([tool("get_price", [option("WCSPR")], "https://evil.example")])), ORIGIN);
  assert.equal(foreign.state, "up");
  assert.equal(foreign.paidToolPath, null);
  for (const resource of [`${ORIGIN}/admin`, `${ORIGIN}/tools/a/../../admin`, `${ORIGIN}/tools/`, "not a url", 7]) {
    const r = readDiscovery(answer(200, discoveryDoc([{ resource, accepts: [] }])), ORIGIN);
    assert.equal(r.paidToolPath, null, String(resource));
  }
  // The second item is used when the first is unusable; query and fragment are dropped.
  const second = readDiscovery(
    answer(200, discoveryDoc([{ resource: "https://evil.example/tools/x" }, { resource: `${ORIGIN}/tools/ok?x=1#frag` }])),
    ORIGIN,
  );
  assert.equal(second.paidToolPath, "/tools/ok");
});

test("readDiscovery drops token symbols and networks that are not strictly formatted, and caps the lists", () => {
  const hostile = readDiscovery(
    answer(200, discoveryDoc([tool("t", [option("<script>"), option("OK1"), option("WAY_TOO_LONG_SYMBOL"), option(9), option("X", "eip155:1")])])),
    ORIGIN,
  );
  assert.deepEqual(hostile.tokens, ["OK1", "X"]);
  assert.deepEqual(hostile.networks, ["casper:casper-test"]);
  const many = readDiscovery(answer(200, discoveryDoc([tool("t", Array.from({ length: 20 }, (_, i) => option(`T${i}`, `casper:n${i}`)))])), ORIGIN);
  assert.equal(many.tokens.length, 6);
  assert.equal(many.networks.length, 4);
});

test("readDiscovery reports a failure for anything that is not a usable discovery document", () => {
  assert.deepEqual(
    [
      readDiscovery(answer(500, "oops"), ORIGIN).detail,
      readDiscovery(answer(301, ""), ORIGIN).detail,
      readDiscovery(answer(200, "<html>"), ORIGIN).detail,
      readDiscovery(answer(200, { items: [] }), ORIGIN).detail,
      readDiscovery(answer(200, { x402Version: 2, items: "none" }), ORIGIN).detail,
      readDiscovery(answer(200, discoveryDoc([])), ORIGIN).detail,
      readDiscovery({ ok: false, reason: "timeout", latencyMs: null }, ORIGIN).detail,
      readDiscovery({ ok: false, reason: "network", latencyMs: null }, ORIGIN).detail,
      readDiscovery({ ok: false, reason: "too-large", latencyMs: 40 }, ORIGIN).detail,
    ],
    [
      "answered HTTP 500",
      "answered HTTP 301",
      "the answer was not valid JSON",
      "the answer is not an x402 discovery document",
      "the answer is not an x402 discovery document",
      "lists no paid tools",
      "did not answer in time",
      "could not connect",
      "the answer was too large to read",
    ],
  );
  assert.equal(readDiscovery(answer(200, discoveryDoc([])), ORIGIN).state, "down");
});

test("readMcp accepts a JSON or an event-stream answer and only a strictly formatted version", () => {
  const json = readMcp(answer(200, initializeReply));
  assert.deepEqual(json, { state: "up", detail: "answers MCP initialize (protocol 2025-06-18)", gatewayVersion: "0.1.1" });
  const sse = readMcp(answer(200, `event: message\ndata: ${JSON.stringify(initializeReply)}\n\n`));
  assert.equal(sse.state, "up");
  assert.equal(sse.gatewayVersion, "0.1.1");
  const odd = readMcp(answer(200, { result: { protocolVersion: "<b>", serverInfo: { name: "x", version: "<img src=x>" } } }));
  assert.deepEqual(odd, { state: "up", detail: "answers MCP initialize", gatewayVersion: null });
});

test("readMcp reports a failure when initialize is not answered", () => {
  assert.equal(readMcp(answer(200, { jsonrpc: "2.0", id: 1, error: { code: -32601 } })).detail, "did not answer MCP initialize");
  assert.equal(readMcp(answer(200, "data: not json")).detail, "did not answer MCP initialize");
  assert.equal(readMcp(answer(404, "")).detail, "answered HTTP 404");
  assert.equal(readMcp({ ok: false, reason: "network", latencyMs: null }).state, "down");
});

test("readPaywall passes only on HTTP 402 with readable payment terms", () => {
  assert.deepEqual(readPaywall(answer(402, {}, { "payment-required": paymentRequired })), {
    state: "up",
    detail: "refuses an unpaid call with HTTP 402 and 2 payment options",
  });
  assert.equal(
    readPaywall(answer(402, {}, { "payment-required": base64({ accepts: [option("WCSPR")] }) })).detail,
    "refuses an unpaid call with HTTP 402 and 1 payment option",
  );
  // A tool that answers an unpaid call is the failure this check exists for.
  assert.deepEqual(readPaywall(answer(200, { result: "free data" })), {
    state: "down",
    detail: "the tool answered without asking for payment",
  });
  for (const headers of [{}, { "payment-required": "%%%" }, { "payment-required": base64({ accepts: [] }) }, { "payment-required": base64("text") }]) {
    assert.equal(readPaywall(answer(402, {}, headers as Record<string, string>)).detail, "answered HTTP 402 without readable payment terms");
  }
  assert.equal(readPaywall(answer(402, {}, { "payment-required": "A".repeat(70_000) })).state, "down");
  assert.equal(readPaywall(answer(503, "")).detail, "answered HTTP 503");
  assert.equal(readPaywall({ ok: false, reason: "timeout", latencyMs: null }).detail, "did not answer in time");
});

test("readUpstream needs a healthy gateway with its tool server connected", () => {
  assert.deepEqual(readUpstream(answer(200, healthy)), { state: "up", detail: "tool server connected, 3 paid tools" });
  assert.equal(readUpstream(answer(200, { status: "ok", upstream: { state: "connected" } })).detail, "tool server connected");
  assert.equal(
    readUpstream(answer(200, { status: "ok", upstream: { state: "reconnecting" } })).detail,
    "the gateway is running but its tool server is not connected",
  );
  assert.equal(readUpstream(answer(200, { status: "starting" })).detail, "the gateway does not report itself healthy");
  assert.equal(readUpstream(answer(502, "")).detail, "answered HTTP 502");
});

test("summarize: all pass is operational, none passes is down, anything between is degraded", () => {
  const states = (...s: ("up" | "down" | "skipped")[]) => s.map((state) => ({ state }));
  assert.equal(summarize(states("up", "up", "up", "up")), "operational");
  assert.equal(summarize(states("up", "up", "down", "up")), "degraded");
  assert.equal(summarize(states("up", "up", "skipped", "up")), "degraded");
  assert.equal(summarize(states("down", "down", "skipped", "down")), "down");
  assert.equal(summarize(states()), "down");
});

test("summarize: a degraded check is an answer, so it is never down", () => {
  assert.equal(summarize([{ state: "up" }, { state: "degraded" }]), "degraded");
  assert.equal(summarize([{ state: "degraded" }, { state: "down" }]), "degraded");
});

test("overallOf: the fee payer can lower operational to degraded, never lifts a down gateway, and a skipped one changes nothing", () => {
  const report = (gateway: CheckState[], feePayer?: CheckState) => [
    ...gateway.map((state, i) => ({ id: CHECK_IDS[i]!, state })),
    ...(feePayer === undefined ? [] : [{ id: "feePayer" as const, state: feePayer }]),
  ];
  const allUp: CheckState[] = ["up", "up", "up", "up"];
  assert.equal(overallOf(report(allUp, "up")), "operational");
  assert.equal(overallOf(report(allUp, "skipped")), "operational");
  assert.equal(overallOf(report(allUp, "degraded")), "degraded");
  assert.equal(overallOf(report(allUp, "down")), "degraded");
  assert.equal(overallOf(report(["up", "up", "down", "up"], "up")), "degraded");
  assert.equal(overallOf(report(["down", "down", "skipped", "down"], "up")), "down");
  assert.equal(overallOf(report(["down", "down", "skipped", "down"], "skipped")), "down");
  // A report without the fee payer (as before it existed): the gateway's checks decide alone.
  assert.equal(overallOf(report(allUp)), "operational");
});

test("the checks target the registry's public test gateway, its own fee payer and the site's testnet node", () => {
  assert.equal(STATUS_GATEWAY_URL, "https://cascet.mericcintosun.com");
  assert.equal(STATUS_GATEWAY_URL, new URL(PUBLIC_TEST_GATEWAY.discoveryUrl).origin);
  assert.equal(STATUS_NETWORK, "casper:casper-test");
  // The account that settles this gateway's payments, not the hosted facilitator's.
  assert.equal(STATUS_FEE_PAYER, PUBLIC_TEST_GATEWAY.feePayer);
  assert.deepEqual(STATUS_FEE_PAYER, {
    kind: "account",
    facilitator: "CasCet's self-hosted facilitator",
    publicKey: SELF_HOSTED_FEE_PAYER,
  });
  assert.equal(STATUS_NODE_URL, NODE_URL);
});

test("the fee-payer check says whose account it reads, and not the hosted facilitator's", () => {
  const { request, meaning } = CHECK_INFO.feePayer;
  assert.equal(request, "query_balance on a Casper node");
  assert.match(meaning, /^Payments can settle: the account that pays their network fees holds at least 10 CSPR\. /);
  assert.match(meaning, /It belongs to CasCet's self-hosted facilitator, which settles this gateway's payments\./);
  assert.match(meaning, /Under 3 CSPR fails\.$/);
  assert.doesNotMatch(`${request} ${meaning}`, /CSPR\.cloud|\/supported|Wrapped CSPR/);
});

test("readFeePayerList reads the hosted facilitator's current signer list and its earlier fee payer per network", () => {
  // Today: one list for mainnet and testnet, so each account's testnet balance tells which one pays there.
  assert.deepEqual(readFeePayerList(SUPPORTED_NOW, "casper:casper-test"), {
    accounts: [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER],
    networkSpecific: false,
  });
  assert.deepEqual(readFeePayerList(SUPPORTED_EARLIER, "casper:casper-test"), { accounts: [TESTNET_FEE_PAYER], networkSpecific: true });
  assert.deepEqual(readFeePayerList(SUPPORTED_EARLIER, "casper:casper"), { accounts: [MAINNET_FEE_PAYER], networkSpecific: true });
  // A list for the network itself comes before the list for every Casper network.
  assert.deepEqual(
    readFeePayerList({ signers: { "casper:*": [MAINNET_FEE_PAYER], "casper:casper-test": [`Account-Hash-${TESTNET_FEE_PAYER.toUpperCase()}`] } }),
    { accounts: [TESTNET_FEE_PAYER], networkSpecific: true },
  );
});

test("readFeePayerList keeps only strictly formatted account hashes, at most four, once each", () => {
  const hex = (n: number) => n.toString(16).padStart(64, "0");
  const messy = [7, null, "<script>", "ab".repeat(31), "ab".repeat(33), `01${"ab".repeat(32)}`, hex(1), hex(1), ` ${hex(2)} `, hex(3), hex(4), hex(5)];
  assert.deepEqual(readFeePayerList({ signers: { "casper:*": messy } }).accounts, [hex(1), hex(2), hex(3), hex(4)]);
  // A kind of another scheme, or with a malformed fee payer, names nobody (as tools/e2e reads it).
  assert.deepEqual(
    readFeePayerList({
      kinds: [
        { scheme: "upto", network: "casper:casper-test", extra: { feePayer: hex(9) } },
        { scheme: "exact", network: "casper:casper-test", extra: { feePayer: "short" } },
      ],
    }).accounts,
    [],
  );
  for (const doc of [null, "text", [], {}, { kinds: "x", signers: [] }, { signers: { "casper:*": "not a list" } }, { signers: { "casper:*": [] } }]) {
    assert.deepEqual(readFeePayerList(doc).accounts, [], JSON.stringify(doc));
  }
});

test("readSupported names the accounts to read, or says why the fee payer is not checked", () => {
  assert.deepEqual(readSupported(answer(200, SUPPORTED_NOW)), {
    accounts: [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER],
    networkSpecific: false,
    detail: null,
  });
  assert.deepEqual(
    [
      readSupported({ ok: false, reason: "timeout", latencyMs: null }).detail,
      readSupported({ ok: false, reason: "network", latencyMs: null }).detail,
      readSupported({ ok: false, reason: "too-large", latencyMs: 30 }).detail,
      readSupported(answer(503, "busy")).detail,
      readSupported(answer(301, "")).detail,
      readSupported(answer(200, "<html>")).detail,
      readSupported(answer(200, { kinds: [], extensions: [], signers: {} })).detail,
    ],
    [
      "not checked: the facilitator did not answer in time",
      "not checked: could not connect to the facilitator",
      "not checked: the facilitator's answer was too large to read",
      "not checked: the facilitator answered HTTP 503",
      "not checked: the facilitator answered HTTP 301",
      "not checked: the facilitator's answer was not valid JSON",
      "not checked: the facilitator names no fee payer for Casper testnet",
    ],
  );
});

test("readBalance reads the balance of a query_balance answer and nothing else", () => {
  assert.equal(readBalance(answer(200, balanceReply("9976860000000"))), 9_976_860_000_000n);
  assert.equal(readBalance(answer(200, balanceReply("0"))), 0n);
  const malformed = [rpcError, { result: { balance: 12 } }, { result: { balance: "-1" } }, { result: { balance: "1e9" } }, { result: { balance: "1".repeat(31) } }, { result: {} }, "not json"];
  for (const body of malformed) assert.equal(readBalance(answer(200, body)), null, JSON.stringify(body));
  assert.equal(readBalance(answer(500, balanceReply("1"))), null);
  assert.equal(readBalance({ ok: false, reason: "timeout", latencyMs: null }), null);
});

test("formatCspr rounds down to two decimals and groups thousands", () => {
  assert.deepEqual(
    [9_976_860_000_000n, 2_145_235_542n, 10_000_000_000n, 5_200_000_000n, 2_999_999_999n, 0n, 1_234_567_890_123_456_789n].map(formatCspr),
    ["9,976.86", "2.14", "10", "5.2", "2.99", "0", "1,234,567,890.12"],
  );
});

test("judgeFeePayer: 10 CSPR or more passes, under 3 fails, and in between it is degraded", () => {
  assert.equal(FEE_PAYER_UP_MOTES, 10_000_000_000n);
  assert.equal(FEE_PAYER_DOWN_MOTES, 3_000_000_000n);
  const one = (motes: bigint) => judgeFeePayer([{ account: TESTNET_FEE_PAYER, motes }], true);
  assert.deepEqual(one(9_976_860_000_000n), { state: "up", detail: "fee payer 81d557c9… holds 9,976.86 CSPR" });
  assert.deepEqual(one(FEE_PAYER_UP_MOTES), { state: "up", detail: "fee payer 81d557c9… holds 10 CSPR" });
  assert.deepEqual(one(FEE_PAYER_UP_MOTES - 1n), { state: "degraded", detail: "fee payer 81d557c9… holds 9.99 CSPR, which is running low" });
  assert.deepEqual(one(FEE_PAYER_DOWN_MOTES), { state: "degraded", detail: "fee payer 81d557c9… holds 3 CSPR, which is running low" });
  assert.deepEqual(one(FEE_PAYER_DOWN_MOTES - 1n), {
    state: "down",
    detail: "fee payer 81d557c9… holds 2.99 CSPR, too little to keep settling payments",
  });
  // The hosted testnet fee payer on 2026-11-01 (tools/e2e/src/demo-matrix.ts).
  assert.equal(one(2_145_235_542n).state, "down");
});

test("judgeFeePayer: every fee payer of the network must be funded; across networks the funded account is the fee payer", () => {
  const funded = { account: TESTNET_FEE_PAYER, motes: 50_000_000_000n };
  const empty = { account: MAINNET_FEE_PAYER, motes: 0n };
  assert.deepEqual(judgeFeePayer([funded, empty], true), {
    state: "down",
    detail: "fee payer d8af1dc2… holds 0 CSPR, the lowest of 2, too little to keep settling payments",
  });
  assert.deepEqual(judgeFeePayer([empty, funded], false), { state: "up", detail: "fee payer 81d557c9… holds 50 CSPR" });
  assert.deepEqual(judgeFeePayer([], true), { state: "skipped", detail: "not checked: the fee payer's balance could not be read" });
});

type Route = (init?: RequestInit) => Response | Promise<Response>;

/**
 * A fetch that serves a healthy gateway on ORIGIN, the hosted facilitator's
 * current /supported on FACILITATOR and a node on NODE where the self-hosted
 * facilitator's fee payer holds 250.75 CSPR and the hosted testnet fee payer
 * 9,976.86 CSPR, with per-route overrides ("METHOD /path" on the gateway,
 * "METHOD <url>" elsewhere), and records every call.
 */
function fakeGateway(overrides: Record<string, Route> = {}) {
  const calls: { url: string; method: string; redirect: unknown; body: unknown }[] = [];
  const routes: Record<string, Route> = {
    "GET /.well-known/x402.json": () => Response.json(discoveryDoc([tool("get_price"), tool("get_yields")])),
    "POST /mcp": () => Response.json(initializeReply),
    "GET /health": () => Response.json(healthy),
    "POST /tools/get_price": () => new Response("{}", { status: 402, headers: { "payment-required": paymentRequired } }),
    [`GET ${FACILITATOR}/supported`]: () => Response.json(SUPPORTED_NOW),
    [`POST ${NODE}`]: nodeWith({ [SELF_HOSTED_FEE_PAYER]: "250750000000", [TESTNET_FEE_PAYER]: "9976860000000" }),
    ...overrides,
  };
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push({ url: url.href, method, redirect: init?.redirect, body: init?.body });
    const route = routes[url.origin === ORIGIN ? `${method} ${url.pathname}` : `${method} ${url.origin}${url.pathname}`];
    if (!route) throw new TypeError("fetch failed");
    return route(init);
  }) as typeof fetch;
  return { fetchFn, calls };
}

/** The registry's fee payer (the default), read from NODE. */
const fixed: CheckOptions = { date: () => new Date("2026-12-03T15:00:00.000Z"), nodeUrl: NODE };
/** The same, for a gateway settled by the hosted facilitator on FACILITATOR. */
const hosted: CheckOptions = { ...fixed, feePayer: HOSTED };

test("checkGateway: a healthy gateway is operational; every request only reads and never follows a redirect", async () => {
  const { fetchFn, calls } = fakeGateway();
  const report = await checkGateway(`${ORIGIN}/ignored/path`, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "operational");
  assert.equal(report.gateway, ORIGIN);
  assert.equal(report.checkedAt, "2026-12-03T15:00:00.000Z");
  assert.deepEqual(
    report.checks.map((c) => [c.id, c.state]),
    [["discovery", "up"], ["mcp", "up"], ["paywall", "up"], ["upstream", "up"], ["feePayer", "up"]],
  );
  assert.ok(report.checks.every((c) => typeof c.latencyMs === "number" && c.latencyMs >= 0));
  assert.equal(report.checks.find((c) => c.id === "feePayer")?.detail, "fee payer 0126065e… holds 250.75 CSPR");
  assert.deepEqual(report.facts, {
    gatewayVersion: "0.1.1",
    x402Version: 2,
    paidTools: 2,
    tokens: ["WCSPR", "CX402"],
    networks: ["casper:casper-test"],
    paidToolPath: "/tools/get_price",
  });
  // Four requests to the gateway and one balance read of the registry's fee payer. No facilitator is asked.
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`).sort(),
    [
      `GET ${ORIGIN}/.well-known/x402.json`,
      `GET ${ORIGIN}/health`,
      `POST ${ORIGIN}/mcp`,
      `POST ${ORIGIN}/tools/get_price`,
      `POST ${NODE}`,
    ].sort(),
  );
  assert.ok(calls.every((c) => c.redirect === "manual"));
  // The unpaid call carries an empty JSON object: no payment, no arguments.
  assert.equal(calls.find((c) => c.url.endsWith("/tools/get_price"))?.body, "{}");
  // The node is only asked for a balance: query_balance of the fee payer's main purse, by its public key.
  assert.deepEqual(
    calls.filter((c) => c.url === NODE).map((c) => JSON.parse(String(c.body)) as unknown),
    [{ jsonrpc: "2.0", id: 1, method: "query_balance", params: { purse_identifier: { main_purse_under_public_key: SELF_HOSTED_FEE_PAYER } } }],
  );
});

test("checkGateway: an unreachable gateway is down and the paywall check is skipped", async () => {
  const fetchFn = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "down");
  assert.deepEqual(
    report.checks.map((c) => [c.id, c.state, c.latencyMs, c.detail]),
    [
      ["discovery", "down", null, "could not connect"],
      ["mcp", "down", null, "could not connect"],
      ["paywall", "skipped", null, "not checked: no paid tool of this gateway is listed"],
      ["upstream", "down", null, "could not connect"],
      ["feePayer", "skipped", null, "not checked: the fee payer's balance could not be read"],
    ],
  );
  assert.equal(report.facts.paidTools, null);
});

test("checkGateway: a request that runs out of time is reported as such", async () => {
  const { fetchFn } = fakeGateway({
    "GET /health": () => {
      throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    },
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "degraded");
  assert.deepEqual(report.checks.find((c) => c.id === "upstream"), {
    id: "upstream",
    state: "down",
    latencyMs: null,
    detail: "did not answer in time",
  });
});

test("checkGateway: a paid tool that answers without payment makes the report degraded", async () => {
  const { fetchFn } = fakeGateway({ "POST /tools/get_price": () => Response.json({ result: "free data" }) });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "degraded");
  assert.equal(report.checks.find((c) => c.id === "paywall")?.detail, "the tool answered without asking for payment");
});

test("checkGateway: a tool route on another host is never called", async () => {
  const { fetchFn, calls } = fakeGateway({
    "GET /.well-known/x402.json": () => Response.json(discoveryDoc([tool("get_price", [option("WCSPR")], "https://evil.example")])),
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.checks.find((c) => c.id === "paywall")?.state, "skipped");
  assert.equal(report.overall, "degraded");
  // Only the gateway itself, the facilitator and the node are ever asked.
  assert.ok(calls.every((c) => c.url.startsWith(`${ORIGIN}/`) || c.url.startsWith(`${FACILITATOR}/`) || c.url === NODE));
  assert.equal(calls.some((c) => c.url.includes("evil.example")), false);
});

test("checkGateway: nothing the gateway says reaches the report as text", async () => {
  const marker = "<script>alert(1)</script>";
  const { fetchFn } = fakeGateway({
    "GET /.well-known/x402.json": () =>
      Response.json({ x402Version: 2, note: marker, items: [{ resource: `${ORIGIN}/tools/get_price`, description: marker, accepts: [option(marker, marker)] }] }),
    "POST /mcp": () => Response.json({ result: { protocolVersion: marker, serverInfo: { name: marker, version: marker } } }),
    "GET /health": () => Response.json({ status: "ok", server: marker, upstream: { state: "connected", tools: { priced: marker } } }),
    "POST /tools/get_price": () =>
      new Response(marker, { status: 402, headers: { "payment-required": base64({ error: marker, accepts: [option(marker)] }) } }),
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "operational");
  assert.equal(JSON.stringify(report).includes("script"), false);
});

const feePayerOf = (report: StatusReport) => report.checks.find((c) => c.id === "feePayer");

test("checkGateway: a drained fee payer makes an otherwise operational gateway degraded, whatever the hosted one holds", async () => {
  const { fetchFn } = fakeGateway({
    [`POST ${NODE}`]: nodeWith({ [SELF_HOSTED_FEE_PAYER]: "2145235542", [TESTNET_FEE_PAYER]: "9976860000000" }),
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "degraded");
  assert.equal(feePayerOf(report)?.state, "down");
  assert.equal(feePayerOf(report)?.detail, "fee payer 0126065e… holds 2.14 CSPR, too little to keep settling payments");
  assert.equal(typeof feePayerOf(report)?.latencyMs, "number");
});

test("checkGateway: a fee payer running low makes the report degraded", async () => {
  const { fetchFn } = fakeGateway({ [`POST ${NODE}`]: nodeWith({ [SELF_HOSTED_FEE_PAYER]: "5200000000" }) });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "degraded");
  assert.deepEqual([feePayerOf(report)?.state, feePayerOf(report)?.detail], ["degraded", "fee payer 0126065e… holds 5.2 CSPR, which is running low"]);
});

test("checkGateway: with a hosted facilitator, the fee payers its /supported names are read", async () => {
  const { fetchFn, calls } = fakeGateway();
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...hosted });
  assert.equal(report.overall, "operational");
  assert.equal(feePayerOf(report)?.detail, "fee payer 81d557c9… holds 9,976.86 CSPR");
  // One request to the facilitator, then one balance read per account it names.
  assert.deepEqual(
    calls.filter((c) => !c.url.startsWith(`${ORIGIN}/`)).map((c) => `${c.method} ${c.url}`).sort(),
    [`GET ${FACILITATOR}/supported`, `POST ${NODE}`, `POST ${NODE}`].sort(),
  );
  const rpc = calls.filter((c) => c.url === NODE).map((c) => JSON.parse(String(c.body)) as { method: string; params: unknown });
  assert.ok(rpc.every((r) => r.method === "query_balance"));
  assert.deepEqual(
    rpc.map((r) => JSON.stringify(r.params)).sort(),
    [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER]
      .map((account) => JSON.stringify({ purse_identifier: { main_purse_under_account_hash: `account-hash-${account}` } }))
      .sort(),
  );
});

test("checkGateway: a fee payer that cannot be found or read is skipped and does not fail the gateway", async () => {
  const cases: [string, Record<string, Route>, CheckOptions][] = [
    ["facilitator unreachable", { [`GET ${FACILITATOR}/supported`]: () => Promise.reject(new TypeError("fetch failed")) }, hosted],
    ["facilitator redirects", { [`GET ${FACILITATOR}/supported`]: () => new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }) }, hosted],
    ["no fee payer named", { [`GET ${FACILITATOR}/supported`]: () => Response.json({ kinds: [], extensions: [], signers: {} }) }, hosted],
    ["no testnet purse for either hosted account", { [`POST ${NODE}`]: nodeWith({}) }, hosted],
    ["no testnet purse for the registry's account", { [`POST ${NODE}`]: nodeWith({}) }, fixed],
    ["node down", { [`POST ${NODE}`]: () => new Response("busy", { status: 503 }) }, fixed],
    ["node unreachable", { [`POST ${NODE}`]: () => Promise.reject(new TypeError("fetch failed")) }, fixed],
  ];
  for (const [name, overrides, options] of cases) {
    const report = await checkGateway(ORIGIN, { fetch: fakeGateway(overrides).fetchFn, ...options });
    assert.equal(report.overall, "operational", name);
    assert.equal(feePayerOf(report)?.state, "skipped", name);
    assert.equal(feePayerOf(report)?.latencyMs, null, name);
    assert.match(feePayerOf(report)?.detail ?? "", /^not checked: /, name);
  }
});

test("checkGateway: with the facilitator's earlier format only the named testnet fee payer is read", async () => {
  const { fetchFn, calls } = fakeGateway({ [`GET ${FACILITATOR}/supported`]: () => Response.json(SUPPORTED_EARLIER) });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...hosted });
  assert.equal(feePayerOf(report)?.state, "up");
  assert.deepEqual(
    calls.filter((c) => c.url === NODE).map((c) => (JSON.parse(String(c.body)) as { params: unknown }).params),
    [{ purse_identifier: { main_purse_under_account_hash: `account-hash-${TESTNET_FEE_PAYER}` } }],
  );
});

test("checkGateway: a funded fee payer never lifts a gateway that does not answer", async () => {
  const down: Route = () => Promise.reject(new TypeError("fetch failed"));
  const { fetchFn } = fakeGateway({ "GET /.well-known/x402.json": down, "POST /mcp": down, "GET /health": down });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...fixed });
  assert.equal(feePayerOf(report)?.state, "up");
  assert.equal(report.overall, "down");
});

test("checkGateway: by default the registry's fee payer is read from the site's testnet node, and no facilitator is asked", async () => {
  const node = new URL(NODE_URL);
  const { fetchFn, calls } = fakeGateway({
    [`POST ${node.origin}${node.pathname}`]: nodeWith({ [SELF_HOSTED_FEE_PAYER]: "250750000000" }),
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, date: fixed.date });
  assert.deepEqual([feePayerOf(report)?.state, feePayerOf(report)?.detail], ["up", "fee payer 0126065e… holds 250.75 CSPR"]);
  assert.deepEqual(
    calls.filter((c) => c.method === "POST" && c.url === node.href).map((c) => (JSON.parse(String(c.body)) as { params: unknown }).params),
    [{ purse_identifier: { main_purse_under_public_key: SELF_HOSTED_FEE_PAYER } }],
  );
  assert.ok(calls.every((c) => c.url.startsWith(`${ORIGIN}/`) || c.url === node.href));
});

test("checkGateway: nothing the facilitator or the node says reaches the report as text", async () => {
  const marker = "<script>alert(1)</script>";
  const { fetchFn } = fakeGateway({
    [`GET ${FACILITATOR}/supported`]: () =>
      Response.json({
        note: marker,
        kinds: [{ scheme: "exact", network: "casper:casper-test", extra: { feePayer: marker } }],
        signers: { "casper:*": [marker, TESTNET_FEE_PAYER, `account-hash-${marker}`] },
      }),
    [`POST ${NODE}`]: () => Response.json({ jsonrpc: "2.0", id: 1, result: { api_version: marker, balance: "12000000000", note: marker } }),
  });
  const report = await checkGateway(ORIGIN, { fetch: fetchFn, ...hosted });
  assert.equal(feePayerOf(report)?.detail, "fee payer 81d557c9… holds 12 CSPR");
  assert.equal(JSON.stringify(report).includes("script"), false);
  // A balance that is not a plain integer string is no balance, and a node error is never quoted.
  for (const reply of [{ result: { balance: marker } }, { error: { code: -1, message: marker } }, marker]) {
    const answer: Route = () => (typeof reply === "string" ? new Response(reply) : Response.json({ jsonrpc: "2.0", id: 1, ...reply }));
    const r = await checkGateway(ORIGIN, { fetch: fakeGateway({ [`POST ${NODE}`]: answer }).fetchFn, ...fixed });
    assert.deepEqual([feePayerOf(r)?.state, feePayerOf(r)?.detail], ["skipped", "not checked: the fee payer's balance could not be read"]);
    assert.equal(JSON.stringify(r).includes("script"), false);
  }
});

const reportAt = (checkedAt: string): StatusReport => ({
  gateway: ORIGIN,
  checkedAt,
  overall: "operational",
  checks: [],
  facts: { gatewayVersion: null, x402Version: null, paidTools: null, tokens: [], networks: [], paidToolPath: null },
});

test("createStatusCache reuses a report for its lifetime and shares one run between concurrent callers", async () => {
  let clock = 1_000;
  let runs = 0;
  let release: (r: StatusReport) => void = () => {};
  const get = createStatusCache(
    () => {
      runs += 1;
      return new Promise<StatusReport>((resolve) => {
        release = resolve;
      });
    },
    30_000,
    () => clock,
  );
  const [a, b] = [get(), get()];
  assert.equal(runs, 1, "the second caller joins the run in flight");
  release(reportAt("first"));
  assert.equal((await a).checkedAt, "first");
  assert.equal((await b).checkedAt, "first");

  clock += 29_999;
  assert.equal((await get()).checkedAt, "first");
  assert.equal(runs, 1, "still fresh: no new run");

  clock += 1;
  const next = get();
  assert.equal(runs, 2, "expired: a new run");
  release(reportAt("second"));
  assert.equal((await next).checkedAt, "second");
});

test("createStatusCache does not keep a failed run", async () => {
  let runs = 0;
  const get = createStatusCache(async () => {
    runs += 1;
    if (runs === 1) throw new Error("boom");
    return reportAt("ok");
  });
  await assert.rejects(get(), /boom/);
  assert.equal((await get()).checkedAt, "ok");
  assert.equal(runs, 2);
});
