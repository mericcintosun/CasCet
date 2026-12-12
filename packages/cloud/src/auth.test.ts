import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AGENT_HEADERS, signAgentRequest, signCasperText, signInText } from "@cascet/client";
import { Router } from "express";
import { createAuth } from "./auth.js";
import type { CloudModule } from "./context.js";
import { openDb } from "./db.js";
import { createLedger } from "./ledger.js";
import { HEALTH_PER_MINUTE } from "./server.js";
import { signIn, tempCloud, throwawayKey, type TempCloud } from "./testing.js";

let clock = Date.now();
const now = () => new Date(clock);

/** A module with one admin route and one agent route, to exercise the middlewares. */
const probe: CloudModule = {
  routes: ctx => {
    const r = Router();
    r.get("/v1/admin/ping", ctx.auth.requireAdmin(), (_req, res) => void res.json({ ok: true }));
    r.post("/v1/agents/echo", ctx.auth.requireAgent(), (req, res) => void res.json({ agent: req.agent, body: req.body }));
    r.get("/v1/agents/echo", ctx.auth.requireAgent(), (req, res) => void res.json({ agent: req.agent }));
    return r;
  },
};

let cloud: TempCloud;
before(async () => {
  cloud = await tempCloud({}, { now, modules: [probe] });
});
after(async () => {
  await cloud.close();
});

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${cloud.url}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function get(path: string, headers: Record<string, string> = {}) {
  const res = await fetch(`${cloud.url}${path}`, { headers });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function challengeAndSign(key: ReturnType<typeof throwawayKey>) {
  const ch = (await post("/v1/auth/challenge", { publicKey: key.publicKey })).body;
  const text = signInText({ origin: ch.origin, network: ch.network, publicKey: key.publicKey, nonce: ch.nonce, issued: ch.issued, expires: ch.expires });
  return { ch, signature: signCasperText(key.pem, key.algorithm, text) };
}

describe("health", () => {
  it("answers ok", async () => {
    const res = await get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.network, "casper:casper-test");
  });

  it("is rate-limited per IP like every other route", async () => {
    const statuses: number[] = [];
    for (let i = 0; i <= HEALTH_PER_MINUTE; i++) {
      const res = await fetch(`${cloud.url}/health`, { headers: { "x-forwarded-for": "203.0.113.200" } });
      statuses.push(res.status);
      await res.arrayBuffer();
    }
    assert.deepEqual(statuses.slice(0, -1).filter(s => s !== 200), []);
    assert.equal(statuses.at(-1), 429);
    assert.equal((await get("/health")).status, 200);
  });
});

describe("sign-in", () => {
  it("challenge → verify → token works, logout revokes it", async () => {
    for (const alg of ["ed25519", "secp256k1"] as const) {
      const key = throwawayKey(alg);
      const token = await signIn(cloud, key);
      const me = await get("/v1/me", { authorization: `Bearer ${token}` });
      assert.equal(me.status, 200);
      assert.equal(me.body.publicKey, key.publicKey);
      assert.equal(me.body.accountHash, key.accountHash);
      assert.equal(me.body.admin, false);
      assert.equal((await post("/v1/auth/logout", {}, { authorization: `Bearer ${token}` })).status, 200);
      assert.equal((await get("/v1/me", { authorization: `Bearer ${token}` })).status, 401);
    }
  });

  it("refuses a reused nonce", async () => {
    const key = throwawayKey();
    const { ch, signature } = await challengeAndSign(key);
    assert.equal((await post("/v1/auth/verify", { publicKey: key.publicKey, nonce: ch.nonce, signature })).status, 200);
    const again = await post("/v1/auth/verify", { publicKey: key.publicKey, nonce: ch.nonce, signature });
    assert.equal(again.status, 401);
    assert.equal(again.body.error.code, "challenge_invalid");
  });

  it("refuses an expired challenge", async () => {
    const key = throwawayKey();
    const { ch, signature } = await challengeAndSign(key);
    clock += 6 * 60_000;
    try {
      const res = await post("/v1/auth/verify", { publicKey: key.publicKey, nonce: ch.nonce, signature });
      assert.equal(res.status, 401);
    } finally {
      clock -= 6 * 60_000;
    }
  });

  it("refuses a wrong signature, and the challenge is spent", async () => {
    const key = throwawayKey();
    const other = throwawayKey();
    const { ch } = await challengeAndSign(key);
    const text = signInText({ origin: ch.origin, network: ch.network, publicKey: key.publicKey, nonce: ch.nonce, issued: ch.issued, expires: ch.expires });
    const forged = signCasperText(other.pem, other.algorithm, text);
    const res = await post("/v1/auth/verify", { publicKey: key.publicKey, nonce: ch.nonce, signature: forged });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "bad_signature");
  });

  it("refuses a bad public key and caps open challenges", async () => {
    assert.equal((await post("/v1/auth/challenge", { publicKey: "01abc" })).status, 400);
    const key = throwawayKey();
    for (let i = 0; i < 5; i++) assert.equal((await post("/v1/auth/challenge", { publicKey: key.publicKey })).status, 200);
    assert.equal((await post("/v1/auth/challenge", { publicKey: key.publicKey })).status, 429);
  });

  it("caps open challenges per key AND client IP, so a stranger cannot lock the owner out", () => {
    const key = throwawayKey();
    for (let i = 0; i < 5; i++) cloud.ctx.auth.challenge(key.publicKey, "198.51.100.7");
    assert.throws(() => cloud.ctx.auth.challenge(key.publicKey, "198.51.100.7"), /too many open sign-in challenges/);
    assert.ok(cloud.ctx.auth.challenge(key.publicKey, "203.0.113.9").nonce);
  });
});

describe("rate limit", () => {
  it("limits sign-in requests per client IP (the address the local proxy names); other clients keep their own bucket", async () => {
    const limited = await tempCloud({}, { authPerMinute: 2 });
    try {
      const key = throwawayKey();
      const send = (path: string, forwardedFor: string, body: unknown) =>
        fetch(`${limited.url}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": forwardedFor },
          body: JSON.stringify(body),
        });
      const ask = (forwardedFor: string) => send("/v1/auth/challenge", forwardedFor, { publicKey: key.publicKey });
      assert.equal((await ask("203.0.113.60")).status, 200);
      assert.equal((await ask("203.0.113.60")).status, 200);
      const refused = await ask("203.0.113.60");
      assert.equal(refused.status, 429);
      assert.equal(((await refused.json()) as { error: { code: string } }).error.code, "rate_limited");
      assert.ok(Number(refused.headers.get("retry-after")) >= 1);
      // verify counts in the same bucket; an address written in front of the proxy's entry changes nothing.
      assert.equal((await send("/v1/auth/verify", "198.51.100.3, 203.0.113.60", {})).status, 429);
      assert.equal((await ask("203.0.113.61")).status, 200);
    } finally {
      await limited.close();
    }
  });
});

describe("rate limit (IPv6 sign-in and session routes)", () => {
  it("counts sign-in per IPv6 /64: a neighbour in the same /56 cannot lock out another /64", async () => {
    const limited = await tempCloud({}, { authPerMinute: 2 });
    try {
      const key = throwawayKey();
      const ask = (forwardedFor: string) =>
        fetch(`${limited.url}/v1/auth/challenge`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": forwardedFor },
          body: JSON.stringify({ publicKey: key.publicKey }),
        }).then(res => res.status);
      // Two other /64s in 2001:db8:7:100::/56 use the per-IP budget's worth between them; one goes over its own.
      assert.equal(await ask("2001:db8:7:100::1"), 200);
      assert.equal(await ask("2001:db8:7:101::1"), 200);
      assert.equal(await ask("2001:db8:7:101::2"), 200);
      assert.equal(await ask("2001:db8:7:101:ffff::9"), 429);
      // A fresh /64 in the same /56 still has its own budget.
      assert.equal(await ask("2001:db8:7:1ff::1"), 200);
      assert.equal(await ask("2001:db8:7:1ff::2"), 200);
      assert.equal(await ask("2001:db8:7:1ff::3"), 429);
    } finally {
      await limited.close();
    }
  });

  it("holds one /48 (and one IPv4 /24) to the looser network limit; refusals per /64 do not count against it", async () => {
    const limited = await tempCloud({}, { authPerMinute: 2, authNetworkPerMinute: 5 });
    try {
      const key = throwawayKey();
      const send = (path: string, forwardedFor: string, body: unknown) =>
        fetch(`${limited.url}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": forwardedFor },
          body: JSON.stringify(body),
        }).then(res => res.status);
      const ask = (forwardedFor: string) => send("/v1/auth/challenge", forwardedFor, { publicKey: key.publicKey });
      // One /64 floods: 2 pass, the rest are refused per /64 and leave the /48's budget at 3.
      for (let i = 0; i < 2; i++) assert.equal(await ask("2001:db8:8:1::1"), 200);
      for (let i = 0; i < 10; i++) assert.equal(await ask("2001:db8:8:1::1"), 429);
      // A neighbour /64 in the same /48 still signs in.
      assert.equal(await ask("2001:db8:8:2::1"), 200);
      assert.equal(await ask("2001:db8:8:2::1"), 200);
      // Rotating /64s: one more passes, then the /48 is at 5 and every /64 in it waits (verify too).
      assert.equal(await ask("2001:db8:8:3::1"), 200);
      assert.equal(await ask("2001:db8:8:4::1"), 429);
      assert.equal(await ask("2001:db8:8:ffff::1"), 429);
      assert.equal(await send("/v1/auth/verify", "2001:db8:8:5::1", {}), 429);
      // Another /48 is not affected.
      assert.equal(await ask("2001:db8:9:1::1"), 200);
      // IPv4 counts per /24 the same way.
      for (let host = 1; host <= 5; host++) assert.equal(await ask(`198.51.100.${host}`), 200);
      assert.equal(await ask("198.51.100.200"), 429);
      assert.equal(await ask("198.51.101.1"), 200);
    } finally {
      await limited.close();
    }
  });

  it("puts a per-IP limit in front of the session lookup on GET /v1/me and POST /v1/auth/logout", async () => {
    const limited = await tempCloud({}, { sessionPerMinute: 3 });
    try {
      const call = (method: "GET" | "POST", path: string, forwardedFor: string, token = "x".repeat(43)) =>
        fetch(`${limited.url}${path}`, {
          method,
          headers: { "content-type": "application/json", "x-forwarded-for": forwardedFor, authorization: `Bearer ${token}` },
          body: method === "POST" ? "{}" : undefined,
        }).then(res => res.status);
      assert.equal(await call("GET", "/v1/me", "203.0.113.90"), 401);
      assert.equal(await call("POST", "/v1/auth/logout", "203.0.113.90"), 401);
      assert.equal(await call("GET", "/v1/me", "203.0.113.90"), 401);
      // Over the limit: refused before any session lookup, on both routes (one bucket).
      assert.equal(await call("GET", "/v1/me", "203.0.113.90"), 429);
      assert.equal(await call("POST", "/v1/auth/logout", "203.0.113.90"), 429);
      // Another client keeps its own bucket, and a real session still works there.
      const token = await signIn(limited, throwawayKey());
      assert.equal(await call("GET", "/v1/me", "203.0.113.91", token), 200);
      assert.equal(await call("POST", "/v1/auth/logout", "203.0.113.91", token), 200);
      assert.equal(await call("GET", "/v1/me", "203.0.113.91", token), 401);
    } finally {
      await limited.close();
    }
  });
});

describe("open sign-in challenges", () => {
  it("one network cannot fill the table: a /48 rotating /64s and 100 IPv4 addresses leave honest sign-ins working", async () => {
    const capped = await tempCloud({}, { challengeCaps: { perNetwork: 4, total: 40 } });
    try {
      const sql = capped.ctx.db.sql;
      const openCount = (where = "1 = 1", ...params: string[]) =>
        Number((sql.prepare(`SELECT COUNT(*) AS n FROM auth_challenges WHERE ${where} AND used_at IS NULL`).get(...params) as { n: number }).n);
      const ask = async (from: string, key = throwawayKey()) => {
        const res = await fetch(`${capped.url}/v1/auth/challenge`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": from },
          body: JSON.stringify({ publicKey: key.publicKey }),
        });
        return { status: res.status, body: (await res.json()) as Record<string, any> };
      };
      const attackerKey = throwawayKey();
      // One /48, a new /64 for every request: never refused, but it keeps 4 open challenges at most.
      for (let i = 0; i < 100; i++) assert.equal((await ask(`2001:db8:66:${i.toString(16)}::1`, attackerKey)).status, 200);
      assert.equal(openCount("net = ?", "2001:db8:66::/48"), 4);
      // 100 IPv4 addresses in 25 /24s: 100 open would be more than the table holds; the oldest go.
      for (let n = 0; n < 25; n++) for (let m = 1; m <= 4; m++) assert.equal((await ask(`198.51.${n}.${m}`, attackerKey)).status, 200);
      assert.equal(openCount(), 40);

      // An honest client on another network asks, the /48 keeps rotating meanwhile, and the honest sign-in still works.
      const honest = throwawayKey();
      const ch = await ask("203.0.113.77", honest);
      assert.equal(ch.status, 200);
      for (let i = 100; i < 150; i++) assert.equal((await ask(`2001:db8:66:${i.toString(16)}::1`, attackerKey)).status, 200);
      assert.equal(openCount(), 40);
      const text = signInText({ origin: ch.body.origin, network: ch.body.network, publicKey: honest.publicKey, nonce: ch.body.nonce, issued: ch.body.issued, expires: ch.body.expires });
      const verified = await fetch(`${capped.url}/v1/auth/verify`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" },
        body: JSON.stringify({ publicKey: honest.publicKey, nonce: ch.body.nonce, signature: signCasperText(honest.pem, honest.algorithm, text) }),
      });
      assert.equal(verified.status, 200);
      // Still single use.
      const again = await fetch(`${capped.url}/v1/auth/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publicKey: honest.publicKey, nonce: ch.body.nonce, signature: signCasperText(honest.pem, honest.algorithm, text) }),
      });
      assert.equal(again.status, 401);
    } finally {
      await capped.close();
    }
  });

  it("drops the oldest open challenge when the table is full, instead of answering 503; per network first", () => {
    const db = openDb(":memory:");
    const ledger = createLedger(db, { graceDays: 7, suspendDays: 30, now });
    const config = { publicOrigin: "http://127.0.0.1:4600", network: "casper:casper-test" as const, adminPublicKeys: [] as string[] };
    const small = createAuth({ config, db, ledger, now, challengeCaps: { perNetwork: 2, total: 3 } });
    try {
      const key = throwawayKey();
      const signed = (ch: { nonce: string; issued: string; expires: string }) => ({
        publicKey: key.publicKey,
        nonce: ch.nonce,
        signature: signCasperText(key.pem, key.algorithm, signInText({ ...ch, origin: config.publicOrigin, network: config.network, publicKey: key.publicKey })),
      });
      // Network 192.0.2.0/24 holds 2: its third pushes out its first.
      const a1 = small.challenge(key.publicKey, "192.0.2.1");
      const a2 = small.challenge(key.publicKey, "192.0.2.2");
      const a3 = small.challenge(key.publicKey, "192.0.2.3");
      assert.throws(() => small.verify(signed(a1)), (err: any) => err.status === 401 && err.code === "challenge_invalid");
      // The table holds 3 (a2, a3, b1): b2 from yet another network pushes out the oldest of all (a2), never a 503.
      const b1 = small.challenge(key.publicKey, "2001:db8:1:2::1");
      const b2 = small.challenge(key.publicKey, "2001:db8:2:2::1");
      assert.throws(() => small.verify(signed(a2)), (err: any) => err.status === 401 && err.code === "challenge_invalid");
      assert.ok(small.verify(signed(a3)).token);
      assert.ok(small.verify(signed(b1)).token);
      assert.ok(small.verify(signed(b2)).token);
      // Used challenges do not count as open, and stay single use.
      const c1 = small.challenge(key.publicKey, "198.51.100.1");
      assert.ok(small.verify(signed(c1)).token);
      assert.throws(() => small.verify(signed(c1)), (err: any) => err.code === "challenge_invalid");
    } finally {
      small.close();
      db.close();
    }
  });
});

describe("admin", () => {
  it("needs a listed key and a fresh session", async () => {
    const user = await signIn(cloud, throwawayKey());
    assert.equal((await get("/v1/admin/ping", { authorization: `Bearer ${user}` })).status, 403);
    assert.equal((await get("/v1/admin/ping")).status, 401);
    const admin = await signIn(cloud, cloud.adminKey);
    assert.equal((await get("/v1/admin/ping", { authorization: `Bearer ${admin}` })).status, 200);
    clock += 11 * 60_000;
    try {
      const stale = await get("/v1/admin/ping", { authorization: `Bearer ${admin}` });
      assert.equal(stale.status, 403);
      assert.equal(stale.body.error.code, "stale_session");
    } finally {
      clock -= 11 * 60_000;
    }
  });
});

describe("agent requests", () => {
  const agent = throwawayKey("ed25519");
  const sign = (method: string, path: string, body?: string, at = now(), key = agent) =>
    signAgentRequest({ pem: key.pem, algorithm: "ed25519", origin: cloud.config.publicOrigin, team: "team_1", method, path, body, now: at });
  before(() => {
    cloud.ctx.db.sql
      .prepare("INSERT INTO team_agents(team_id, public_key, account_hash, state, joined_at) VALUES ('team_1', ?, ?, 'active', ?)")
      .run(agent.publicKey, agent.accountHash, now().toISOString());
  });

  it("refuses an unenrolled key before checking its signature, and stores no nonce for it", async () => {
    const stranger = throwawayKey("ed25519");
    const before = (cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM agent_nonces").get() as { n: number }).n;
    const res = await post("/v1/agents/echo", "{}", sign("POST", "/v1/agents/echo", "{}", now(), stranger));
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "not_enrolled");
    assert.equal((cloud.ctx.db.sql.prepare("SELECT COUNT(*) AS n FROM agent_nonces").get() as { n: number }).n, before);
  });

  it("keeps used nonces in the database (a restart does not reopen the replay window)", async () => {
    const headers = sign("POST", "/v1/agents/echo", "{}");
    assert.equal((await post("/v1/agents/echo", "{}", headers)).status, 200);
    const nonce = headers[AGENT_HEADERS.nonce]!;
    assert.ok(cloud.ctx.db.sql.prepare("SELECT 1 FROM agent_nonces WHERE nonce = ?").get(nonce));
  });

  it("accepts a signed POST and GET", async () => {
    const body = JSON.stringify({ hello: "world" });
    const res = await post("/v1/agents/echo", body, sign("POST", "/v1/agents/echo", body));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.agent, { publicKey: agent.publicKey, accountHash: agent.accountHash, team: "team_1" });
    const g = await get("/v1/agents/echo?team=team_1", sign("GET", "/v1/agents/echo?team=team_1"));
    assert.equal(g.status, 200);
  });

  it("refuses a tampered body", async () => {
    const headers = sign("POST", "/v1/agents/echo", JSON.stringify({ amount: 1 }));
    assert.equal((await post("/v1/agents/echo", JSON.stringify({ amount: 1000 }), headers)).status, 401);
  });

  it("refuses a stale time", async () => {
    const body = "{}";
    const headers = sign("POST", "/v1/agents/echo", body, new Date(clock - 5 * 60_000));
    assert.equal((await post("/v1/agents/echo", body, headers)).status, 401);
  });

  it("refuses a reused nonce", async () => {
    const body = "{}";
    const headers = sign("POST", "/v1/agents/echo", body);
    assert.equal((await post("/v1/agents/echo", body, headers)).status, 200);
    assert.equal((await post("/v1/agents/echo", body, headers)).status, 401);
  });

  it("refuses another path or a swapped agent header", async () => {
    const body = "{}";
    assert.equal((await post("/v1/agents/echo", body, sign("POST", "/v1/agents/other", body))).status, 401);
    // A swapped key is not enrolled: refused before any signature check.
    const headers = { ...sign("POST", "/v1/agents/echo", body), [AGENT_HEADERS.agent]: throwawayKey().publicKey };
    assert.equal((await post("/v1/agents/echo", body, headers)).status, 403);
  });
});

describe("agent nonce caps", () => {
  it("caps used nonces per agent key and pushes out the oldest instead of answering 503; single use stays", async () => {
    const capped = await tempCloud({}, { now, modules: [probe], agentNonceCaps: { perKey: 3, total: 7 } });
    try {
      const sql = capped.ctx.db.sql;
      const [a, b, c] = [throwawayKey("ed25519"), throwawayKey("ed25519"), throwawayKey("ed25519")];
      for (const key of [a, b, c]) {
        sql
          .prepare("INSERT INTO team_agents(team_id, public_key, account_hash, state, joined_at) VALUES ('team_1', ?, ?, 'active', ?)")
          .run(key.publicKey, key.accountHash, now().toISOString());
      }
      const signFor = (key: ReturnType<typeof throwawayKey>) =>
        signAgentRequest({ pem: key.pem, algorithm: "ed25519", origin: capped.config.publicOrigin, team: "team_1", method: "POST", path: "/v1/agents/echo", body: "{}", now: now() });
      const send = (headers: Record<string, string>) =>
        fetch(`${capped.url}/v1/agents/echo`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}" }).then(res => res.status);
      const stored = (key: ReturnType<typeof throwawayKey>) =>
        (sql.prepare("SELECT nonce FROM agent_nonces WHERE agent = ? ORDER BY rowid").all(key.publicKey) as { nonce: string }[]).map(row => row.nonce);
      const total = () => Number((sql.prepare("SELECT COUNT(*) AS n FROM agent_nonces").get() as { n: number }).n);

      const fromB = signFor(b);
      assert.equal(await send(fromB), 200);
      // Agent a sends twice its cap: every request is served, a keeps its 3 newest nonces, b keeps its own.
      const fromA: Record<string, string>[] = [];
      for (let i = 0; i < 6; i++) {
        fromA.push(signFor(a));
        assert.equal(await send(fromA[i]!), 200);
      }
      assert.deepEqual(stored(a), fromA.slice(3).map(h => h[AGENT_HEADERS.nonce]));
      assert.deepEqual(stored(b), [fromB[AGENT_HEADERS.nonce]]);
      // The nonces still kept are single use.
      assert.equal(await send(fromA[5]!), 401);
      assert.equal(await send(fromA[3]!), 401);
      assert.equal(await send(fromB), 401);

      // The table in all holds 7 (b 1, a 3, c 3); one more pushes out the oldest overall (b's first), never a 503.
      for (let i = 0; i < 3; i++) assert.equal(await send(signFor(c)), 200);
      assert.equal(total(), 7);
      const fromB2 = signFor(b);
      assert.equal(await send(fromB2), 200);
      assert.equal(total(), 7);
      assert.deepEqual(stored(b), [fromB2[AGENT_HEADERS.nonce]]);
      assert.equal(stored(a).length, 3);
      assert.equal(stored(c).length, 3);
    } finally {
      await capped.close();
    }
  });
});
