import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { after, before, describe, it, mock } from "node:test";
import { parseArgs } from "../args.js";
import { run } from "./hosted.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  pemPath: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  adminKey: Key;
  ctx: {
    ledger: {
      accountForKey(publicKey: string): string;
      grantPeriod(i: { accountId: string; product: string; source: string; until: string; ref: string }): void;
    };
  };
  close(): Promise<void>;
}
interface CloudTesting {
  tempCloud(overrides?: Record<string, unknown>, opts?: { env?: Record<string, string> }): Promise<Cloud>;
  throwawayKey(alg?: "ed25519" | "secp256k1"): Key;
}
interface DevUpstreamModule {
  startDevUpstream(): Promise<{ url: string; lastHeader(name: string): string | undefined; close(): Promise<void> }>;
}

const TESTING = "../../../cloud/src/testing.js";
const DEV_UPSTREAM = "../../../cloud/src/hosted/dev-upstream.js";
const FAKE_FACILITATOR = "../../../gateway/src/testing/fake-facilitator.js";

const dir = mkdtempSync(join(tmpdir(), "cascet-cli-hosted-test-"));
const SECRET = `cli-secret-${randomBytes(10).toString("hex")}`;
const saved = { kek: process.env.CASCET_CLOUD_KEK_FILE, session: process.env.CASCET_CLOUD_SESSION_FILE };
const logs: string[] = [];
let testing: CloudTesting;
let cloud: Cloud;
let upstream: Awaited<ReturnType<DevUpstreamModule["startDevUpstream"]>>;
let facilitator: { url: string; close(): Promise<void> };

before(async () => {
  for (const level of ["log", "warn", "error"] as const) mock.method(console, level, (...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  const kek = join(dir, "kek");
  writeFileSync(kek, randomBytes(32), { mode: 0o600 });
  process.env.CASCET_CLOUD_KEK_FILE = kek;
  process.env.CASCET_CLOUD_SESSION_FILE = join(dir, "session.json");
  testing = (await import(TESTING)) as CloudTesting;
  upstream = await ((await import(DEV_UPSTREAM)) as DevUpstreamModule).startDevUpstream();
  const fake = (await import(FAKE_FACILITATOR)) as { startFakeFacilitator(): Promise<typeof facilitator> };
  facilitator = await fake.startFakeFacilitator();
  cloud = await testing.tempCloud(
    { hosted: { enabled: true, allowLoopbackUpstream: true, blockedIps: ["203.0.113.250"] }, facilitator: { url: facilitator.url } },
    { env: { CASCET_CLOUD_DEV: "on", CASCET_CLOUD_KEK_FILE: kek } },
  );
});

after(async () => {
  await cloud.close();
  await upstream.close();
  await facilitator.close();
  rmSync(dir, { recursive: true, force: true });
  for (const [name, value] of [
    ["CASCET_CLOUD_KEK_FILE", saved.kek],
    ["CASCET_CLOUD_SESSION_FILE", saved.session],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  mock.restoreAll();
});

async function gateway(key: Key, words: string[], stdin = ""): Promise<string[]> {
  const parsed = parseArgs(["cloud", "gateway", ...words, `--url=${cloud.url}`, `--key=${key.pemPath}`]);
  const out: string[] = [];
  await run({ ...parsed, command: "gateway", positionals: parsed.positionals.slice(1) }, { stdin: Readable.from([stdin]), print: l => void out.push(l) });
  return out;
}

describe("cascet cloud gateway", () => {
  it("create, probe, price, secret from stdin, header, approve, activate (connect line), usage, pause, delete", async () => {
    const seller = testing.throwawayKey();
    // Hosted gateways need a plan (here a pilot grant) before anything is created.
    cloud.ctx.ledger.grantPeriod({
      accountId: cloud.ctx.ledger.accountForKey(seller.publicKey),
      product: "hosted_gateway",
      source: "pilot",
      until: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      ref: "pilot:cli",
    });
    // Another account as payTo needs that account's key to sign a claim.
    const other = testing.throwawayKey();
    await assert.rejects(
      gateway(seller, ["create", "--slug=cli-other", "--name=x", `--upstream=${upstream.url}`, `--payto=${other.accountHash}`]),
      /--payto-key/,
    );
    // Without --payto the gateway pays the seller's own account.
    const created = await gateway(seller, ["create", "--slug=cli-quotes", "--name=CLI quotes", `--upstream=${upstream.url}`]);
    const id = /^(gw_[0-9a-f]{16})/.exec(created[0]!)?.[1];
    assert.ok(id, created.join("\n"));

    assert.match((await gateway(seller, ["probe", id])).join("\n"), /quote[\s\S]*ping|ping[\s\S]*quote/);
    await gateway(seller, ["price", id, "quote", "$0.01", "--settle-first"]);
    const priced = (await gateway(seller, ["price", id, "ping", "free"])).join("\n");
    assert.match(priced, /tool quote: \$0\.01 \(settle first\)/);
    assert.match(priced, /tool ping: free/);

    assert.match((await gateway(seller, ["secret", "set", id, "UPSTREAM_AUTH"], `${SECRET}\n`)).join("\n"), /fingerprint [0-9a-f]{12}/);
    await gateway(seller, ["header", id, "X-Upstream-Auth", "Bearer ${UPSTREAM_AUTH}"]);
    const shown = (await gateway(seller, ["show", id])).join("\n");
    assert.match(shown, /secret UPSTREAM_AUTH: fingerprint/);
    assert.ok(!shown.includes(SECRET));

    await assert.rejects(gateway(seller, ["approve", id]), /admin|403/i);
    await gateway(cloud.adminKey, ["approve", id]);
    const activated = (await gateway(seller, ["activate", id])).join("\n");
    assert.match(activated, new RegExp(`CASCET_ALLOWED_PAYTO=${seller.accountHash} CASCET_ALLOWED_ASSETS=[0-9a-f]{64} cascet connect ${cloud.url}/g/cli-quotes/mcp`));
    assert.match((await gateway(seller, ["list"])).join("\n"), /cli-quotes {2}active \(running\)/);

    // The tenant sends the secret to the upstream as the header.
    const ping = await fetch(`${cloud.url}/g/cli-quotes/tools/ping`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(ping.status, 200);
    assert.equal(upstream.lastHeader("x-upstream-auth"), `Bearer ${SECRET}`);

    assert.match((await gateway(seller, ["usage", id])).join("\n"), /total: 0 settled calls/);
    await assert.rejects(gateway(seller, ["secret", "rm", id, "UPSTREAM_AUTH"]), /header/);
    assert.match((await gateway(seller, ["pause", id])).join("\n"), /paused/);
    assert.match((await gateway(seller, ["delete", id])).join("\n"), /deleted/);
    assert.match((await gateway(seller, ["list"])).join("\n"), /no hosted gateways/);
  });

  it("refuses mainnet and a bad id before any request", async () => {
    const key = testing.throwawayKey();
    await assert.rejects(gateway(key, ["list", "--network=mainnet"]), /testnet only/);
    await assert.rejects(gateway(key, ["show", "not-an-id"]), /gateway id/);
  });

  it("the secret never reaches a log line", () => {
    assert.equal(logs.filter(l => l.includes(SECRET)).length, 0);
  });
});
