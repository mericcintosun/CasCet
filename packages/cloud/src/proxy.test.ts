import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import { createProxyHandler } from "./proxy.js";

interface Seen {
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

let target: http.Server;
let targetPort = 0;
let front: http.Server;
let frontUrl = "";
const seen: Seen[] = [];

before(async () => {
  target = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => {
      seen.push({ url: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks).toString() });
      if (req.url === "/slow") return; // never answers
      if (req.url === "/redirect") {
        res.writeHead(302, { location: "http://127.0.0.1:1/elsewhere" });
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": "application/json", "payment-response": "abc", connection: "close" });
      res.end(JSON.stringify({ ok: true, url: req.url }));
    });
  });
  await new Promise<void>(resolve => target.listen(0, "127.0.0.1", resolve));
  targetPort = (target.address() as AddressInfo).port;

  const app = express();
  const handler = createProxyHandler({
    resolve: req => (req.params.slug === "demo" ? { port: targetPort, path: req.url } : undefined),
    maxBodyBytes: 1024,
    timeoutMs: 300,
  });
  app.use("/g/:slug", handler);
  front = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => front.once("listening", resolve));
  frontUrl = `http://127.0.0.1:${(front.address() as AddressInfo).port}`;
});

after(async () => {
  front.closeAllConnections();
  target.closeAllConnections();
  await new Promise<void>(resolve => front.close(() => resolve()));
  await new Promise<void>(resolve => target.close(() => resolve()));
});

describe("proxy", () => {
  it("strips the prefix, keeps payment headers, sets X-Forwarded-*", async () => {
    const res = await fetch(`${frontUrl}/g/demo/mcp?x=1`, {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": "sig-123", "x-cascet-team": "t" },
      body: JSON.stringify({ a: 1 }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("payment-response"), "abc");
    assert.deepEqual(await res.json(), { ok: true, url: "/mcp?x=1" });
    const last = seen[seen.length - 1]!;
    assert.equal(last.url, "/mcp?x=1");
    assert.equal(last.headers["payment-signature"], "sig-123");
    assert.equal(last.body, '{"a":1}');
    assert.match(String(last.headers["x-forwarded-for"]), /127\.0\.0\.1/);
    assert.equal(last.headers["x-forwarded-proto"], "http");
    assert.match(String(last.headers["x-forwarded-host"]), /^127\.0\.0\.1:\d+$/);
  });

  it("answers 404 for an unknown slug", async () => {
    const res = await fetch(`${frontUrl}/g/nope/mcp`, { method: "POST", body: "{}" });
    assert.equal(res.status, 404);
  });

  it("answers 413 over the body cap", async () => {
    const res = await fetch(`${frontUrl}/g/demo/mcp`, { method: "POST", body: "x".repeat(4096) });
    assert.equal(res.status, 413);
  });

  it("does not follow redirects", async () => {
    const res = await fetch(`${frontUrl}/g/demo/redirect`, { method: "POST", body: "{}", redirect: "manual" });
    assert.equal(res.status, 302);
  });

  it("answers 504 on timeout", async () => {
    const res = await fetch(`${frontUrl}/g/demo/slow`, { method: "POST", body: "{}" });
    assert.equal(res.status, 504);
  });

  it("caps requests in flight per client IP, and frees the slot when one ends", async () => {
    const app = express();
    app.use("/g/:slug", createProxyHandler({ resolve: req => ({ port: targetPort, path: req.url }), maxBodyBytes: 1024, timeoutMs: 400, maxInFlightPerIp: 2 }));
    const small = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => small.once("listening", resolve));
    const url = `http://127.0.0.1:${(small.address() as AddressInfo).port}/g/demo`;
    try {
      const slow = [fetch(`${url}/slow`, { method: "POST", body: "{}" }), fetch(`${url}/slow`, { method: "POST", body: "{}" })];
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal((await fetch(`${url}/mcp`, { method: "POST", body: "{}" })).status, 429);
      for (const res of await Promise.all(slow)) assert.equal(res.status, 504);
      assert.equal((await fetch(`${url}/mcp`, { method: "POST", body: "{}" })).status, 200);
    } finally {
      await new Promise<void>(resolve => small.close(() => resolve()));
    }
  });
});
