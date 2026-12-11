import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express, { type Request } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import { byAccount, byAgent, byIp, FixedWindowStore, limitOptions, RATE_WINDOW_MS } from "./rate-limit.js";
import { TRUST_PROXY } from "./server.js";

/** An app set up like the service: the same "trust proxy". */
function serviceLikeApp() {
  const app = express();
  app.set("trust proxy", TRUST_PROXY);
  return app;
}

/** A request as Express sees it: from TCP peer `peer`, with an optional X-Forwarded-For. */
function requestFrom(peer: string, forwardedFor?: string): Request {
  return Object.create(serviceLikeApp().request, {
    headers: { value: forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor } },
    socket: { value: { remoteAddress: peer } },
  }) as Request;
}

describe("rate-limit keys", () => {
  it("byIp is the address the local proxy saw; what a client writes into X-Forwarded-For is not its key", () => {
    assert.equal(byIp(requestFrom("127.0.0.1", "203.0.113.5")), "203.0.113.5");
    // Addresses in front of the proxy's own entry are the client's words: ignored.
    assert.equal(byIp(requestFrom("127.0.0.1", "198.51.100.1, 203.0.113.5")), "203.0.113.5");
    assert.equal(byIp(requestFrom("127.0.0.1", "127.0.0.1, 203.0.113.5")), "203.0.113.5");
    // A peer that is not the local proxy is the client itself, whatever the header says.
    assert.equal(byIp(requestFrom("198.51.100.9", "203.0.113.5")), "198.51.100.9");
    // Without the header (a local health check), the peer.
    assert.equal(byIp(requestFrom("127.0.0.1")), "127.0.0.1");
    assert.equal(byIp(requestFrom("127.0.0.1", "2001:db8:1:2::1")), "2001:db8:1:2::/64");
  });

  it("byAccount and byAgent give each account and agent key its own bucket, the IP before sign-in", () => {
    const signedIn = (accountId: string) =>
      Object.assign(requestFrom("127.0.0.1", "203.0.113.5"), { cloud: { accountId, publicKey: "01".padEnd(66, "a"), sessionCreatedAt: "" } });
    assert.equal(byAccount(signedIn("acc_1")), "acc:acc_1");
    assert.notEqual(byAccount(signedIn("acc_1")), byAccount(signedIn("acc_2")));
    assert.equal(byAccount(requestFrom("127.0.0.1", "203.0.113.5")), "203.0.113.5");
    const agent = (publicKey: string) =>
      Object.assign(requestFrom("127.0.0.1", "203.0.113.5"), { agent: { publicKey, accountHash: `00${"b".repeat(64)}`, team: "team_1" } });
    assert.notEqual(byAgent(agent("01".padEnd(66, "c"))), byAgent(agent("01".padEnd(66, "d"))));
    assert.equal(byAgent(requestFrom("127.0.0.1", "203.0.113.5")), "203.0.113.5");
  });
});

describe("FixedWindowStore", () => {
  it("counts per key in a window that starts at the key's first request", () => {
    let t = 1_000_000;
    const store = new FixedWindowStore(100, () => t);
    store.init({ windowMs: 60_000 } as Options);
    assert.deepEqual(store.increment("a"), { totalHits: 1, resetTime: new Date(1_060_000) });
    t += 30_000;
    assert.equal(store.increment("a").totalHits, 2);
    assert.equal(store.increment("b").totalHits, 1);
    t += 30_000;
    // a's window is over; b's (from 1_030_000) still runs.
    assert.deepEqual(store.increment("a"), { totalHits: 1, resetTime: new Date(1_120_000) });
    assert.equal(store.increment("b").totalHits, 2);
    store.decrement("b");
    assert.equal(store.get("b")?.totalHits, 1);
    store.resetKey("b");
    assert.equal(store.get("b"), undefined);
  });

  it("holds at most maxKeys keys: a new key is refused, not stored, until old windows end", () => {
    let t = 0;
    const store = new FixedWindowStore(2, () => t);
    store.increment("a");
    store.increment("b");
    const refused = store.increment("c");
    assert.ok(refused.totalHits > 1_000_000_000);
    assert.deepEqual(refused.resetTime, new Date(RATE_WINDOW_MS));
    assert.equal(store.get("c"), undefined);
    assert.equal(store.increment("a").totalHits, 2);
    t = RATE_WINDOW_MS + 1;
    assert.equal(store.increment("c").totalHits, 1);
  });
});

describe("limits through express-rate-limit", () => {
  let server: Server;
  let url: string;

  before(async () => {
    const app = serviceLikeApp();
    app.get("/ip", rateLimit(limitOptions({ perMinute: 2, key: byIp })), (_req, res) => void res.json({ ok: true }));
    app.get("/full", rateLimit(limitOptions({ perMinute: 5, key: byIp, maxKeys: 1 })), (_req, res) => void res.json({ ok: true }));
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    await new Promise<void>(resolve => {
      server.close(() => resolve());
      server.closeIdleConnections();
    });
  });

  /** A request through the local proxy, which names the client in X-Forwarded-For. */
  async function get(path: string, client: string) {
    const res = await fetch(`${url}${path}`, { headers: { "x-forwarded-for": client } });
    return { status: res.status, retryAfter: res.headers.get("retry-after"), headers: res.headers, body: (await res.json()) as Record<string, any> };
  }

  it("answers 429 with the JSON error and Retry-After once a client is over its limit", async () => {
    const first = await get("/ip", "203.0.113.20");
    assert.equal(first.status, 200);
    // No rate-limit headers on normal answers.
    assert.deepEqual([...first.headers.keys()].filter(name => /ratelimit|retry-after/i.test(name)), []);
    assert.equal((await get("/ip", "203.0.113.20")).status, 200);
    const refused = await get("/ip", "203.0.113.20");
    assert.equal(refused.status, 429);
    assert.deepEqual(refused.body, { error: { code: "rate_limited", message: "too many requests; try again later" } });
    const retry = Number(refused.retryAfter);
    assert.ok(Number.isInteger(retry) && retry >= 1 && retry <= 60, `retry-after ${refused.retryAfter}`);
  });

  it("does not share a bucket between clients, and a client cannot leave its bucket by writing X-Forwarded-For", async () => {
    assert.equal((await get("/ip", "203.0.113.30")).status, 200);
    assert.equal((await get("/ip", "203.0.113.30")).status, 200);
    assert.equal((await get("/ip", "203.0.113.30")).status, 429);
    // Other clients behind the same proxy still have their own buckets.
    assert.equal((await get("/ip", "203.0.113.31")).status, 200);
    assert.equal((await get("/ip", "2001:db8:5:6::1")).status, 200);
    // Made-up addresses in front of the proxy's entry do not open a new bucket.
    assert.equal((await get("/ip", "198.51.100.1, 203.0.113.30")).status, 429);
    assert.equal((await get("/ip", "198.51.100.2, 203.0.113.30")).status, 429);
    // One IPv6 host is one /64: changing the interface id does not help either.
    assert.equal((await get("/ip", "2001:db8:5:6::2")).status, 200);
    assert.equal((await get("/ip", "2001:db8:5:6::3")).status, 429);
    assert.equal((await get("/ip", "2001:db8:5:7::1")).status, 200);
  });

  it("refuses a new client with a full window's Retry-After when the limiter holds maxKeys keys", async () => {
    assert.equal((await get("/full", "203.0.113.40")).status, 200);
    const refused = await get("/full", "203.0.113.41");
    assert.equal(refused.status, 429);
    assert.equal(refused.body.error.code, "rate_limited");
    assert.equal(refused.retryAfter, "60");
    // The client it already counts keeps going.
    assert.equal((await get("/full", "203.0.113.40")).status, 200);
  });
});
