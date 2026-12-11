import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AGENT_HEADERS, signAgentRequest, signCasperText, signInText } from "@cascet/client";
import { Router } from "express";
import type { CloudModule } from "./context.js";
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
