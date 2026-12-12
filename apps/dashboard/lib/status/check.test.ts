import { test } from "node:test";
import assert from "node:assert/strict";
import { NODE_URL } from "../casper/constants";
import type { GatewayFeePayer } from "../gateways/registry";
import { checkGateway, createStatusCache, type CheckOptions } from "./check";
import type { StatusReport } from "./report";
import {
  answer,
  balanceReply,
  base64,
  discoveryDoc,
  healthy,
  initializeReply,
  MAINNET_FEE_PAYER,
  option,
  ORIGIN,
  paymentRequired,
  rpcError,
  SELF_HOSTED_FEE_PAYER,
  SUPPORTED_EARLIER,
  SUPPORTED_NOW,
  TESTNET_FEE_PAYER,
  tool,
} from "./test-fixtures";

const FACILITATOR = "https://facilitator.example";
const NODE = "https://node.example/rpc";

/** A gateway settled by a hosted facilitator on FACILITATOR, which names its fee payers in /supported. */
const HOSTED: GatewayFeePayer = { kind: "facilitator", facilitator: "the hosted CSPR.cloud facilitator", url: FACILITATOR };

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
