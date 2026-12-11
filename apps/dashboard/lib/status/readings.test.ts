import { test } from "node:test";
import assert from "node:assert/strict";
import { readDiscovery, readMcp, readPaywall, readUpstream } from "./readings";
import { answer, base64, discoveryDoc, healthy, initializeReply, option, ORIGIN, paymentRequired, tool } from "./test-fixtures";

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
