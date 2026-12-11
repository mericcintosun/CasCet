import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, mock } from "node:test";
import { cascetConfigSchema } from "@cascet/core";
import { hasReceiptsAccess, receiptsTokenFrom } from "./receipts-access.js";
import { startGateway } from "./server.js";
import { createFakeUpstream } from "./testing/fake-upstream.js";
import { startFakeFacilitator } from "./testing/fake-facilitator.js";
import { callPaid, payFor, RECEIPTS_TOKEN, receipts, startHarness, testConfig, type Harness } from "./testing/harness.js";

const TOKEN = "a".repeat(32);

async function withHarness(opts: Parameters<typeof startHarness>[0], run: (h: Harness) => Promise<void>): Promise<void> {
  const h = await startHarness(opts);
  try {
    await run(h);
  } finally {
    await h.close();
  }
}

describe("receipts.expose in the config", () => {
  const base = {
    name: "r",
    upstream: { type: "stdio", command: "node" },
    payTo: `00${"11".repeat(32)}`,
    asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN" },
    pricing: { tools: {} },
  };

  it('defaults to "off", takes "token", and nothing else', () => {
    assert.deepEqual(cascetConfigSchema.parse(base).receipts, { expose: "off" });
    assert.deepEqual(cascetConfigSchema.parse({ ...base, receipts: {} }).receipts, { expose: "off" });
    assert.deepEqual(cascetConfigSchema.parse({ ...base, receipts: { expose: "token" } }).receipts, { expose: "token" });
    for (const expose of ["on", "public", "loopback", true]) {
      assert.equal(cascetConfigSchema.safeParse({ ...base, receipts: { expose } }).success, false, String(expose));
    }
  });
});

describe("the receipts token", () => {
  it("comes from CASCET_RECEIPTS_TOKEN, trimmed, and must be a bearer token of at least 32 characters", () => {
    assert.equal(receiptsTokenFrom({ CASCET_RECEIPTS_TOKEN: ` ${TOKEN}\n` }), TOKEN);
    assert.equal(receiptsTokenFrom({ CASCET_RECEIPTS_TOKEN: "Ab0-._~+/".repeat(4) + "==" }), "Ab0-._~+/".repeat(4) + "==");
    for (const env of [{}, { CASCET_RECEIPTS_TOKEN: "" }, { CASCET_RECEIPTS_TOKEN: "   " }]) {
      assert.throws(
        () => receiptsTokenFrom(env),
        /^Error: CASCET_RECEIPTS_TOKEN is not set: receipts\.expose is "token", so set it to a random secret \(openssl rand -hex 32\)/,
      );
    }
    const secret = "b".repeat(31);
    for (const bad of [secret, `${"c".repeat(20)} ${"c".repeat(20)}`, `${"d".repeat(40)}"`]) {
      assert.throws(
        () => receiptsTokenFrom({ CASCET_RECEIPTS_TOKEN: bad }),
        (err: Error) => /CASCET_RECEIPTS_TOKEN must be at least 32 letters, digits or/.test(err.message) && !err.message.includes(bad),
      );
    }
  });

  it("opens the receipts only to its bearer", () => {
    assert.equal(hasReceiptsAccess(`Bearer ${TOKEN}`, TOKEN), true);
    assert.equal(hasReceiptsAccess(`bearer ${TOKEN}`, TOKEN), true, "the scheme ignores case");
    for (const header of [undefined, "", "Bearer", "Bearer ", TOKEN, `Basic ${TOKEN}`, `Bearer ${TOKEN}x`, `Bearer ${TOKEN.slice(1)}`, `Bearer ${TOKEN} extra`]) {
      assert.equal(hasReceiptsAccess(header, TOKEN), false, String(header));
    }
  });
});

describe("GET /receipts", () => {
  it('answers 404 when receipts.expose is "off" (the default), even to a bearer', async () => {
    await withHarness({ config: { receipts: { expose: "off" } } }, async h => {
      const { header } = await payFor(h, "paid_tool");
      assert.equal((await callPaid(h, "paid_tool", header)).status, 200);
      for (const headers of [{}, { authorization: `Bearer ${RECEIPTS_TOKEN}` }] as Array<Record<string, string>>) {
        const response = await fetch(`${h.base}/receipts`, { headers });
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), { error: 'not found: GET /receipts is off (receipts.expose is "off")' });
      }
    });
  });

  it('answers only the bearer of CASCET_RECEIPTS_TOKEN when receipts.expose is "token"', async () => {
    await withHarness({}, async h => {
      const { header } = await payFor(h, "paid_tool");
      assert.equal((await callPaid(h, "paid_tool", header)).status, 200);
      for (const authorization of [undefined, `Bearer ${"0".repeat(64)}`, RECEIPTS_TOKEN, `Bearer ${RECEIPTS_TOKEN.slice(0, 32)}`]) {
        const response = await fetch(`${h.base}/receipts`, authorization ? { headers: { authorization } } : {});
        assert.equal(response.status, 401, String(authorization));
        assert.equal(response.headers.get("www-authenticate"), 'Bearer realm="receipts"');
        const body = (await response.json()) as { error: string; receipts?: unknown };
        assert.equal(body.error, "GET /receipts needs Authorization: Bearer <the token in CASCET_RECEIPTS_TOKEN>");
        assert.equal(body.receipts, undefined);
      }
      const response = await fetch(`${h.base}/receipts`, { headers: { authorization: `Bearer ${RECEIPTS_TOKEN}` } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const list = await receipts(h);
      assert.equal(list.length, 1);
      assert.equal(list[0]?.tool, "paid_tool");
    });
  });

  it('refuses to start with receipts.expose "token" and no usable token, before contacting anyone', async () => {
    const facilitator = await startFakeFacilitator();
    const upstream = createFakeUpstream({ tools: [{ name: "paid_tool" }] });
    const dir = mkdtempSync(join(tmpdir(), "cascet-receipts-test-"));
    try {
      const cfg = testConfig({ facilitator: { url: facilitator.url }, receipts: { expose: "token" } });
      const options = { createUpstreamTransport: () => upstream.createTransport(), receiptsPath: join(dir, "r.jsonl"), preemptionChecker: null };
      await assert.rejects(startGateway(cfg, { ...options, env: {} }), /CASCET_RECEIPTS_TOKEN is not set: receipts\.expose is "token"/);
      await assert.rejects(startGateway(cfg, { ...options, env: { CASCET_RECEIPTS_TOKEN: "short" } }), /CASCET_RECEIPTS_TOKEN must be at least 32/);
      assert.equal(facilitator.calls.length, 0);
      assert.equal(upstream.connections, 0);
      // "off" needs no token.
      const off = await startGateway(testConfig({ facilitator: { url: facilitator.url } }), { ...options, env: {} });
      await off.close();
    } finally {
      await facilitator.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("says at start-up whether the receipts are exposed, never with the token", async () => {
    for (const [expose, expected] of [
      ["off", '    GET /receipts: off (receipts.expose "off")'],
      ["token", "    GET /receipts: only with the bearer token in CASCET_RECEIPTS_TOKEN"],
    ] as const) {
      const lines: string[] = [];
      const spy = mock.method(console, "log", (_format: unknown, line: unknown) => void lines.push(String(line)));
      let h: Harness | undefined;
      try {
        h = await startHarness({ config: { receipts: { expose } } });
      } finally {
        spy.mock.restore();
      }
      await h.close();
      assert.ok(lines.includes(expected), lines.join("\n"));
      assert.ok(!lines.some(line => line.includes(RECEIPTS_TOKEN)));
    }
  });
});
