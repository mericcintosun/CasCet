import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { featureFlags, parseCloudConfig, type CloudConfig } from "../config.js";
import { cloudLog } from "../context.js";
import { openDb } from "../db.js";
import { createLedger } from "../ledger.js";
import { fakeSettledReceipt, testCloudConfigInput, TEST_REVENUE } from "../testing.js";
import { compileTenantConfig, CompileError, type TenantSpec } from "./compile.js";
import { meterReceipt } from "./meter.js";
import { checkHeaders, checkPayTo, checkSlug, checkTools, checkUpstreamUrl } from "./policy.js";
import { createSecrets } from "./secrets.js";
import { ipKey } from "../rate-limit.js";
import { addressFilter, createGuardedFetch, guardedLookup, isSsrfRefusal, SSRF_CODE, upstreamFailure } from "./ssrf.js";

const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), "cascet-hosted-unit-"));
  dirs.push(d);
  return d;
};
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

async function server(handler: http.RequestListener): Promise<{ port: number; hits: () => number; seen: http.IncomingHttpHeaders[]; close(): Promise<void> }> {
  let hits = 0;
  const seen: http.IncomingHttpHeaders[] = [];
  const s = http.createServer((req, res) => {
    hits++;
    seen.push(req.headers);
    handler(req, res);
  });
  await new Promise<void>(r => s.listen(0, "127.0.0.1", r));
  return {
    port: (s.address() as AddressInfo).port,
    hits: () => hits,
    seen,
    close: () =>
      new Promise<void>(r => {
        s.closeAllConnections();
        s.close(() => r());
      }),
  };
}

async function refusal(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (err) {
    return err;
  }
  throw new Error("expected a refusal");
}

describe("ssrf", () => {
  it("refuses a name whose answer mixes a public and a private address, and never sends the headers", async () => {
    const internal = await server((_q, s) => s.end("internal secret"));
    const g = createGuardedFetch({ resolve: async () => [{ address: "93.184.216.34", family: 4 }, { address: "127.0.0.1", family: 4 }] });
    try {
      const err = await refusal(g.fetch(`http://mixed.example:${internal.port}/`, { headers: { authorization: "Bearer topsecret" } }));
      assert.ok(isSsrfRefusal(err), String(err));
      assert.equal(internal.hits(), 0);
    } finally {
      await g.close();
      await internal.close();
    }
  });

  it("checks every lookup, so a resolver that answers public then 127.0.0.1 is refused the second time", async () => {
    let n = 0;
    const lookup = guardedLookup({ resolve: async () => (n++ === 0 ? [{ address: "93.184.216.34", family: 4 }] : [{ address: "127.0.0.1", family: 4 }]) });
    const ask = () =>
      new Promise<{ err: Error | null; address?: unknown }>(r => lookup("rebind.example", {}, (err, address) => r({ err, address })));
    const first = await ask();
    assert.equal(first.err, null);
    assert.equal(first.address, "93.184.216.34");
    const second = await ask();
    assert.equal((second.err as { code?: string } | null)?.code, SSRF_CODE);
  });

  it("refuses IP literals, [::ffff:127.0.0.1] and 0.0.0.0 at connect time", async () => {
    const internal = await server((_q, s) => s.end("internal secret"));
    const g = createGuardedFetch();
    try {
      for (const url of [
        `http://127.0.0.1:${internal.port}/`,
        `http://[::ffff:127.0.0.1]:${internal.port}/`,
        `http://0.0.0.0:${internal.port}/`,
        `http://2130706433:${internal.port}/`,
        `http://0x7f.1:${internal.port}/`,
        `http://[::1]:${internal.port}/`,
        "https://8.8.8.8/",
      ]) {
        const err = await refusal(g.fetch(url, { headers: { authorization: "Bearer topsecret" } }));
        assert.ok(isSsrfRefusal(err), `${url}: ${String(err)}`);
      }
      assert.equal(internal.hits(), 0);
    } finally {
      await g.close();
      await internal.close();
    }
  });

  it("refuses a name that resolves to 0.0.0.0 or a mapped loopback address", async () => {
    for (const address of ["0.0.0.0", "::ffff:127.0.0.1", "::ffff:7f00:1", "fe80::1", "169.254.169.254"]) {
      const lookup = guardedLookup({ resolve: async () => [{ address, family: address.includes(":") ? 6 : 4 }] });
      const err = await new Promise<Error | null>(r => lookup("x.example", {}, e => r(e)));
      assert.equal((err as { code?: string } | null)?.code, SSRF_CODE, address);
    }
  });

  it("never follows a redirect to loopback", async () => {
    const internal = await server((_q, s) => s.end("internal secret"));
    const redirector = await server((_q, s) => {
      s.writeHead(302, { location: `http://127.0.0.1:${internal.port}/secret` }).end();
    });
    const g = createGuardedFetch({ allowLoopback: true });
    try {
      const res = await g.fetch(`http://127.0.0.1:${redirector.port}/`, { redirect: "follow" });
      assert.equal(res.status, 302);
      assert.equal(internal.hits(), 0);
    } finally {
      await g.close();
      await redirector.close();
      await internal.close();
    }
  });

  it("caps a 100 MB response body", async () => {
    const chunk = Buffer.alloc(64 * 1024, 120);
    let sent = 0;
    const big = await server((_q, s) => {
      s.writeHead(200, { "content-type": "application/octet-stream" });
      const pump = () => {
        while (sent < 100 * 1024 * 1024) {
          sent += chunk.length;
          if (!s.write(chunk)) return void s.once("drain", pump);
        }
        s.end();
      };
      s.on("close", () => (sent = Infinity));
      pump();
    });
    const g = createGuardedFetch({ allowLoopback: true });
    try {
      let received = 0;
      const err = await refusal(
        g.fetch(`http://127.0.0.1:${big.port}/`).then(async r => {
          const reader = r.body!.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) return;
            received += value.byteLength;
          }
        }),
      );
      assert.ok(err instanceof Error);
      assert.ok(received <= 5 * 1024 * 1024, `read ${received} bytes before the cap`);
    } finally {
      await g.close();
      await big.close();
    }
  });

  it("the address filter blocks private ranges, the configured own IPs, and lets a public address through", () => {
    const blocked = addressFilter({ blockedIps: ["203.0.114.7"] });
    assert.equal(blocked("8.8.8.8"), false);
    assert.equal(blocked("2606:4700::1111"), false);
    for (const a of ["10.1.2.3", "::ffff:10.1.2.3", "fe80::1", "fc00::1", "64:ff9b::1", "100.64.0.1", "203.0.114.7", "::", "not-an-ip"]) {
      assert.equal(blocked(a), true, a);
    }
  });

  it("blocks ranges that embed or route to internal addresses, and CIDR entries of blockedIps", () => {
    const blocked = addressFilter({ blockedIps: ["198.51.100.0/24", "2a01:4f8:1:2::/64"] });
    for (const a of ["2002:7f00:1::1", "2002:a00:1::", "2001:0:1::1", "64:ff9b:1::1", "100::1", "fec0::1", "::7f00:1", "192.88.99.1", "198.51.100.9", "2a01:4f8:1:2::7"]) {
      assert.equal(blocked(a), true, a);
    }
    // Outside the blocked /64: allowed.
    assert.equal(blocked("2a01:4f8:1:3::7"), false);
  });

  it("names upstream failures with a fixed reason, never the upstream's text", () => {
    assert.equal(upstreamFailure(Object.assign(new Error("Error POSTing (HTTP 500): <secret body>"), { code: 500 })), "http_status 500");
    assert.equal(upstreamFailure(new Error("Streamable HTTP error: Error POSTing to endpoint (HTTP 404): nope")), "http_status 404");
    assert.equal(upstreamFailure(Object.assign(new Error("fetch failed"), { cause: { code: "CERT_HAS_EXPIRED" } })), "tls");
    assert.equal(upstreamFailure(Object.assign(new Error("x"), { cause: { code: "ENOTFOUND" } })), "dns");
    assert.equal(upstreamFailure(Object.assign(new Error("x"), { cause: { code: "ECONNREFUSED" } })), "unreachable");
    assert.equal(upstreamFailure(new Error("timed out")), "timeout");
    assert.equal(upstreamFailure(Object.assign(new Error("refused"), { code: SSRF_CODE })), "non_public_address");
    assert.equal(upstreamFailure(new Error("<html>whatever the upstream said</html>")), "not_mcp");
  });

  it("rate-limit keys: IPv4 as is, IPv4-mapped stripped, IPv6 cut to the /64", () => {
    assert.equal(ipKey("203.0.113.5"), "203.0.113.5");
    assert.equal(ipKey("::ffff:203.0.113.5"), "203.0.113.5");
    assert.equal(ipKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64");
    assert.equal(ipKey("2001:db8:1:2::1"), ipKey("2001:db8:1:2:ffff::9"));
    assert.equal(ipKey("2001:db8::1"), "2001:db8:0:0::/64");
    assert.notEqual(ipKey("2001:db8:1:2::1"), ipKey("2001:db8:1:3::1"));
  });
});

describe("secrets", () => {
  function setup() {
    const db = openDb(join(tempDir(), "cloud.db"));
    const kek = randomBytes(32);
    return { db, kek, secrets: createSecrets(db, () => kek) };
  }

  it("round trip, write-only listing with a fingerprint", () => {
    const { db, secrets } = setup();
    try {
      secrets.set("gw_1", "UPSTREAM_AUTH", "s3cret-value");
      secrets.set("gw_1", "OTHER", "two");
      assert.deepEqual(secrets.decryptAll("gw_1"), { OTHER: "two", UPSTREAM_AUTH: "s3cret-value" });
      const listed = JSON.stringify(secrets.list("gw_1"));
      assert.ok(!listed.includes("s3cret-value"));
      assert.match(listed, /"fingerprint":"[0-9a-f]{12}"/);
      secrets.set("gw_1", "UPSTREAM_AUTH", "rotated");
      assert.equal(secrets.decryptAll("gw_1").UPSTREAM_AUTH, "rotated");
      assert.equal(secrets.list("gw_1").find(s => s.name === "UPSTREAM_AUTH")?.version, 2);
    } finally {
      db.close();
    }
  });

  it("an AAD swap (one secret's ciphertext under another name or gateway) fails to decrypt", () => {
    const { db, secrets } = setup();
    try {
      secrets.set("gw_1", "A_SECRET", "alpha");
      secrets.set("gw_1", "B_SECRET", "beta");
      db.sql.exec(`UPDATE gateway_secrets SET (iv, tag, ciphertext) = (SELECT iv, tag, ciphertext FROM gateway_secrets
        WHERE gateway_id='gw_1' AND name='A_SECRET') WHERE gateway_id='gw_1' AND name='B_SECRET'`);
      assert.throws(() => secrets.decryptAll("gw_1"));
      db.sql.exec("UPDATE gateway_secrets SET gateway_id = 'gw_2' WHERE name = 'A_SECRET'");
      assert.throws(() => secrets.decryptAll("gw_2"));
    } finally {
      db.close();
    }
  });

  it("a wrong KEK fails; shred makes the secrets unreadable", () => {
    const { db, kek, secrets } = setup();
    try {
      secrets.set("gw_1", "TOKEN", "value-1");
      const old = db.sql.prepare("SELECT iv, tag, ciphertext, version FROM gateway_secrets WHERE gateway_id='gw_1'").get() as Record<string, unknown>;
      assert.throws(() => createSecrets(db, () => randomBytes(32)).decryptAll("gw_1"));
      secrets.shred("gw_1");
      assert.deepEqual(secrets.decryptAll("gw_1"), {});
      assert.deepEqual(secrets.list("gw_1"), []);
      // A new DEK cannot open the old ciphertext.
      secrets.set("gw_1", "TOKEN", "value-2");
      db.sql
        .prepare("UPDATE gateway_secrets SET iv = ?, tag = ?, ciphertext = ?, version = ? WHERE gateway_id='gw_1'")
        .run(old.iv as Uint8Array, old.tag as Uint8Array, old.ciphertext as Uint8Array, Number(old.version));
      assert.throws(() => createSecrets(db, () => kek).decryptAll("gw_1"));
    } finally {
      db.close();
    }
  });

  it("refuses bad names, platform names, control characters and too many secrets", () => {
    const { db, secrets } = setup();
    try {
      assert.throws(() => secrets.set("gw_1", "lower", "x"), /name/);
      assert.throws(() => secrets.set("gw_1", "CASCET_HOSTED_FACILITATOR_KEY", "x"), /reserved/);
      assert.throws(() => secrets.set("gw_1", "LINE", "a\nb"), /control/);
      for (let i = 0; i < 8; i++) secrets.set("gw_1", `S${i}`, "x");
      assert.throws(() => secrets.set("gw_1", "S9", "x"), /at most 8/);
    } finally {
      db.close();
    }
  });
});

function cfg(overrides: Record<string, unknown> = {}, env: Record<string, string> = {}): CloudConfig {
  return parseCloudConfig(testCloudConfigInput(tempDir(), overrides), env);
}

const SPEC: TenantSpec = {
  slug: "demo",
  network: "casper:casper-test",
  payTo: `00${"bb".repeat(32)}`,
  upstreamUrl: "https://mcp.example.com/mcp",
  headers: { Authorization: "Bearer ${UPSTREAM_AUTH}" },
  tools: { quote: { price: "$0.01" } },
  freeTools: ["ping"],
};

describe("compile", () => {
  it("builds the tenant config from platform fields only", () => {
    const c = cfg({ facilitator: { url: "http://127.0.0.1:4501" } });
    const out = compileTenantConfig(SPEC, c);
    assert.equal(out.name, "hosted-demo");
    assert.equal(out.facilitator.url, "http://127.0.0.1:4501");
    assert.equal(out.receipts.expose, "off");
    assert.equal(out.eventsUrl, undefined);
    assert.equal(out.anchoring, undefined);
    assert.equal(out.upstream.type, "http");
    assert.equal(out.host, "127.0.0.1");
    assert.equal(out.publicUrl, c.publicOrigin);
    assert.equal(out.pricing.default, undefined);
  });

  it("refuses a seller-set facilitator, eventsUrl, stdio upstream, anchoring and per-tool assets", () => {
    const c = cfg();
    const bad = (extra: Record<string, unknown>) => ({ ...SPEC, ...extra }) as unknown as TenantSpec;
    assert.throws(() => compileTenantConfig(bad({ facilitator: { url: "https://evil.example" } }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ eventsUrl: "https://evil.example/events" }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ upstream: { type: "stdio", command: "sh" } }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ upstreamUrl: "stdio:sh" }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ anchoring: {} }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ tools: { quote: { price: "$0.01", assets: ["x"] } } }), c), CompileError);
    assert.throws(() => compileTenantConfig(bad({ headers: { "X-Key": "${CASCET_HOSTED_FACILITATOR_KEY}" } }), c), CompileError);
  });

  it("refuses mainnet", () => {
    assert.throws(() => compileTenantConfig({ ...SPEC, network: "casper:casper" }, cfg()), /testnet only/);
    assert.throws(
      () =>
        parseCloudConfig(
          testCloudConfigInput(tempDir(), { network: "casper:casper", billing: { mainnet: true }, hosted: { enabled: true } }),
          { CASCET_CLOUD_MAINNET: "on" },
        ),
      /testnet only/,
    );
  });
});

describe("policy", () => {
  const c = cfg({ hosted: { ownHostnames: ["cascet.example.com"] } });
  const noDev = { devLoopback: false };
  it("upstream URLs: https to a public DNS name only", () => {
    assert.equal(checkUpstreamUrl("https://MCP.Example.com/mcp", c, noDev), "https://mcp.example.com/mcp");
    for (const u of [
      "http://mcp.example.com/mcp",
      "https://mcp.example.com:8443/mcp",
      "https://user:pw@mcp.example.com/",
      "https://127.0.0.1/mcp",
      "https://[::1]/mcp",
      "https://localhost/mcp",
      "https://db.internal/mcp",
      "https://printer.local/mcp",
      "https://cascet.example.com/mcp",
      "https://g.cascet.example.com/mcp",
      "https://2130706433/mcp",
      "http://127.0.0.1:4710/mcp",
    ]) {
      assert.throws(() => checkUpstreamUrl(u, c, noDev), /upstreamUrl/, u);
    }
    assert.equal(checkUpstreamUrl("http://127.0.0.1:4710/mcp", c, { devLoopback: true }), "http://127.0.0.1:4710/mcp");
  });

  it("slug, payTo, tools and headers", () => {
    assert.equal(checkSlug("my-gw"), "my-gw");
    assert.throws(() => checkSlug("pay"));
    assert.throws(() => checkSlug("Bad_Slug"));
    assert.throws(() => checkPayTo(TEST_REVENUE, c), /revenue/);
    assert.throws(() => checkPayTo(`01${"cc".repeat(32)}`, c));
    assert.throws(() => checkTools({ tools: { q: { price: "$0" } } }));
    assert.throws(() => checkTools({ tools: { q: { price: "$0.01", assets: ["x"] } } }));
    assert.throws(() => checkTools({ default: { price: "$0.01" } }));
    assert.throws(() => checkTools({ tools: { q: { price: "$0.01" } }, freeTools: ["q"] }));
    assert.deepEqual(checkTools({ tools: { q: { price: "$0.01" } }, freeTools: ["p"] }), { tools: { q: { price: "$0.01" } }, freeTools: ["p"] });
    assert.deepEqual(checkHeaders({ Authorization: "Bearer ${TOKEN}" }, ["TOKEN"]), { Authorization: "Bearer ${TOKEN}" });
    assert.throws(() => checkHeaders({ Authorization: "Bearer ${MISSING}" }, ["TOKEN"]), /not a secret/);
    for (const name of ["Host", "content-length", "Transfer-Encoding", "Cookie", "Mcp-Session-Id", "MCP-Protocol-Version", "Connection"]) {
      assert.throws(() => checkHeaders({ [name]: "x" }, []), /set by the platform/, name);
    }
    assert.throws(() => checkHeaders({ Authorization: "Bearer $${TOKEN}" }, ["TOKEN"]));
    assert.throws(() => checkHeaders({ "Bad Header": "x" }, []));
  });
});

describe("meter and the four usage-fee locks", () => {
  const ALL_ON = { usageFee: { enabled: true, perCallNanoUsd: "1000000", legalMemoRef: "memo-2027-01" } };
  const cases: Array<{ label: string; overrides: Record<string, unknown>; env: Record<string, string>; fee: boolean }> = [
    { label: "all four locks on", overrides: ALL_ON, env: { CASCET_CLOUD_USAGE_FEE: "on" }, fee: true },
    { label: "config disabled", overrides: { usageFee: { ...ALL_ON.usageFee, enabled: false } }, env: { CASCET_CLOUD_USAGE_FEE: "on" }, fee: false },
    { label: "env off", overrides: ALL_ON, env: {}, fee: false },
    { label: "fee 0", overrides: { usageFee: { ...ALL_ON.usageFee, perCallNanoUsd: "0" } }, env: { CASCET_CLOUD_USAGE_FEE: "on" }, fee: false },
    { label: "no legal memo", overrides: { usageFee: { ...ALL_ON.usageFee, legalMemoRef: " " } }, env: { CASCET_CLOUD_USAGE_FEE: "on" }, fee: false },
  ];
  for (const c of cases) {
    it(`${c.label}: ${c.fee ? "one fee per settled receipt" : "no fee"}`, () => {
      const config = cfg(c.overrides, c.env);
      const db = openDb(join(config.dataDir, "cloud.db"));
      try {
        const ledger = createLedger(db, { graceDays: 7, suspendDays: 30 });
        const ctx = { db, ledger, config, flags: featureFlags(config, c.env), log: cloudLog, now: () => new Date() };
        const seller = `00${"cd".repeat(32)}`;
        const accountId = ledger.accountForPayer(seller);
        ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: "credit_small", payer: seller, priceUsd: "$0.05" }), sku: "credit_small" });
        assert.equal(ledger.creditBalanceNano(accountId), 50_000_000n);

        const paid = fakeSettledReceipt({ server: "hosted-demo", tool: "quote", payTo: seller, status: "unknown", txHash: undefined });
        meterReceipt(ctx, "gw_1", accountId, paid);
        meterReceipt(ctx, "gw_1", accountId, { ...paid, status: "settled", txHash: "ef".repeat(32) });
        meterReceipt(ctx, "gw_1", accountId, { ...paid, status: "settled", txHash: "ef".repeat(32) });
        meterReceipt(ctx, "gw_1", accountId, fakeSettledReceipt({ tool: "quote", status: "failed", txHash: undefined }));
        const rows = db.sql.prepare("SELECT status, fee_nano FROM usage_events WHERE gateway_id = 'gw_1' ORDER BY status").all() as Array<{
          status: string;
          fee_nano: number;
        }>;
        assert.deepEqual(
          rows.map(r => [r.status, Number(r.fee_nano)]),
          [
            ["failed", 0],
            ["settled", c.fee ? 1_000_000 : 0],
          ],
        );
        assert.equal(ledger.creditBalanceNano(accountId), c.fee ? 49_000_000n : 50_000_000n);
        assert.equal(ledger.verifyChain().ok, true);
      } finally {
        db.close();
      }
    });
  }

  it("never charges a call that settled while the fee was off, when it is replayed after the fee is turned on", () => {
    const offConfig = cfg(ALL_ON, {});
    const onEnv = { CASCET_CLOUD_USAGE_FEE: "on" };
    const db = openDb(join(offConfig.dataDir, "cloud.db"));
    try {
      const ledger = createLedger(db, { graceDays: 7, suspendDays: 30 });
      const seller = `00${"ab".repeat(32)}`;
      const accountId = ledger.accountForPayer(seller);
      ledger.recordPayment({ receipt: fakeSettledReceipt({ tool: "credit_small", payer: seller, priceUsd: "$0.05" }), sku: "credit_small" });
      const old = fakeSettledReceipt({ server: "hosted-demo", tool: "quote", payTo: seller, txHash: "aa".repeat(32) });
      meterReceipt({ db, ledger, config: offConfig, flags: featureFlags(offConfig, {}), log: cloudLog, now: () => new Date() }, "gw_2", accountId, old);
      const onCtx = { db, ledger, config: offConfig, flags: featureFlags(offConfig, onEnv), log: cloudLog, now: () => new Date() };
      meterReceipt(onCtx, "gw_2", accountId, old);
      assert.equal(ledger.creditBalanceNano(accountId), 50_000_000n);
      meterReceipt(onCtx, "gw_2", accountId, fakeSettledReceipt({ server: "hosted-demo", tool: "quote", payTo: seller, txHash: "bb".repeat(32) }));
      assert.equal(ledger.creditBalanceNano(accountId), 49_000_000n);
    } finally {
      db.close();
    }
  });
});
