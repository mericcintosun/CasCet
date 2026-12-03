import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_IDS,
  CHECK_INFO,
  checkGateway,
  createStatusCache,
  readDiscovery,
  readMcp,
  readPaywall,
  readUpstream,
  summarize,
  type Probe,
  type StatusReport,
} from "./status";

const ORIGIN = "https://gateway.example";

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

/** A fetch that serves a healthy gateway on ORIGIN, with per-path overrides, and records every call. */
function fakeGateway(overrides: Record<string, () => Response | Promise<Response>> = {}) {
  const calls: { url: string; method: string; redirect: unknown; body: unknown }[] = [];
  const routes: Record<string, () => Response | Promise<Response>> = {
    "GET /.well-known/x402.json": () => Response.json(discoveryDoc([tool("get_price"), tool("get_yields")])),
    "POST /mcp": () => Response.json(initializeReply),
    "GET /health": () => Response.json(healthy),
    "POST /tools/get_price": () => new Response("{}", { status: 402, headers: { "payment-required": paymentRequired } }),
    ...overrides,
  };
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push({ url: url.href, method, redirect: init?.redirect, body: init?.body });
    const route = routes[`${method} ${url.pathname}`];
    if (url.origin !== ORIGIN || !route) throw new TypeError("fetch failed");
    return route();
  }) as typeof fetch;
  return { fetchFn, calls };
}

const fixed = { date: () => new Date("2026-12-03T15:00:00.000Z") };

test("checkGateway: a healthy gateway is operational, with four requests that never follow a redirect", async () => {
  const { fetchFn, calls } = fakeGateway();
  const report = await checkGateway(`${ORIGIN}/ignored/path`, { fetch: fetchFn, ...fixed });
  assert.equal(report.overall, "operational");
  assert.equal(report.gateway, ORIGIN);
  assert.equal(report.checkedAt, "2026-12-03T15:00:00.000Z");
  assert.deepEqual(
    report.checks.map((c) => [c.id, c.state]),
    [["discovery", "up"], ["mcp", "up"], ["paywall", "up"], ["upstream", "up"]],
  );
  assert.ok(report.checks.every((c) => typeof c.latencyMs === "number" && c.latencyMs >= 0));
  assert.deepEqual(report.facts, {
    gatewayVersion: "0.1.1",
    x402Version: 2,
    paidTools: 2,
    tokens: ["WCSPR", "CX402"],
    networks: ["casper:casper-test"],
    paidToolPath: "/tools/get_price",
  });
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`).sort(),
    [`GET ${ORIGIN}/.well-known/x402.json`, `GET ${ORIGIN}/health`, `POST ${ORIGIN}/mcp`, `POST ${ORIGIN}/tools/get_price`],
  );
  assert.ok(calls.every((c) => c.redirect === "manual"));
  // The unpaid call carries an empty JSON object: no payment, no arguments.
  assert.equal(calls.find((c) => c.url.endsWith("/tools/get_price"))?.body, "{}");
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
  assert.ok(calls.every((c) => c.url.startsWith(`${ORIGIN}/`)));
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
