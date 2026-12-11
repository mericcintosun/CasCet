import assert from "node:assert/strict";
import { closeSync, fstatSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "../args.js";
import { agentFetch, cloudEnv, cloudFetch, login, MAX_SESSION_CACHE_BYTES, type CloudEnv } from "./http.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  pemPath: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  close(): Promise<void>;
}
interface CloudTesting {
  tempCloud(overrides?: Record<string, unknown>): Promise<Cloud>;
  throwawayKey(alg?: "ed25519" | "secp256k1"): Key;
}

const TESTING = "../../../cloud/src/testing.js";

let testing: CloudTesting;
let cloud: Cloud;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-cloud-test-"));

before(async () => {
  testing = (await import(TESTING)) as CloudTesting;
  cloud = await testing.tempCloud();
});
after(async () => {
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

/** A file's permission bits and text, both from one open file. */
function readWithMode(path: string): { mode: number; text: string } {
  const fd = openSync(path, "r");
  try {
    return { mode: fstatSync(fd).mode & 0o777, text: readFileSync(fd, "utf8") };
  } finally {
    closeSync(fd);
  }
}

function env(key: Key, extra: Record<string, string> = {}): CloudEnv {
  return cloudEnv(parseArgs(["cloud", "login", `--url=${cloud.url}`, `--key=${key.pemPath}`]), {
    CASCET_CLOUD_SESSION_FILE: join(dir, "session", `${key.accountHash}.json`),
    ...extra,
  });
}

describe("cascet cloud http", () => {
  it("login caches a 0600 token in a 0700 dir and reuses it", async () => {
    const key = testing.throwawayKey("ed25519");
    const e = env(key);
    const first = await login(e);
    assert.equal(first.reused, false);
    assert.equal(first.publicKey, key.publicKey);
    const written = readWithMode(e.sessionFile);
    assert.equal(written.mode, 0o600);
    assert.equal(statSync(join(dir, "session")).mode & 0o777, 0o700);
    const cache = JSON.parse(written.text) as Record<string, { token: string }>;
    assert.equal(cache[`${cloud.url}|${key.publicKey}`]?.token, first.token);
    const second = await login(e);
    assert.equal(second.reused, true);
    assert.equal(second.token, first.token);
    const me = await cloudFetch<{ publicKey: string }>(e, "GET", "/v1/me");
    assert.equal(me.publicKey, key.publicKey);
  });

  it("uses only cache entries that check out, keeps only their checked fields, and skips an oversized cache", async () => {
    const key = testing.throwawayKey("ed25519");
    const e = env(key, { CASCET_CLOUD_SESSION_FILE: join(dir, "planted.json") });
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const other = `https://cloud.example.com|${key.publicKey}`;
    writeFileSync(
      e.sessionFile,
      JSON.stringify({
        // A token that is not a bearer token is never sent: login signs in again.
        [`${cloud.url}|${key.publicKey}`]: { token: "not a token\r\nx-injected: 1", expiresAt: later },
        [other]: { token: "A".repeat(43), expiresAt: later, accountId: "acc_0123456789abcdef", pem: "-----BEGIN PRIVATE KEY-----" },
        "not an origin and key": { token: "B".repeat(43), expiresAt: later },
        [`http://cloud.example.com|${key.publicKey}`]: { token: "C".repeat(43), expiresAt: later },
      }),
      { mode: 0o600 },
    );
    const first = await login(e);
    assert.equal(first.reused, false);
    const kept = JSON.parse(readWithMode(e.sessionFile).text) as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(kept).sort(), [`${cloud.url}|${key.publicKey}`, other].sort());
    assert.deepEqual(kept[other], { token: "A".repeat(43), expiresAt: later, accountId: "acc_0123456789abcdef" });
    assert.equal(kept[`${cloud.url}|${key.publicKey}`]?.token, first.token);
    assert.equal((await login(e)).reused, true);
    // A cache file above the size cap is not read at all.
    writeFileSync(e.sessionFile, JSON.stringify({ ...kept, pad: "x".repeat(MAX_SESSION_CACHE_BYTES) }), { mode: 0o600 });
    assert.equal((await login(e)).reused, false);
    assert.ok(readWithMode(e.sessionFile).text.length < MAX_SESSION_CACHE_BYTES);
  });

  it("secp256k1 keys sign in too", async () => {
    const key = testing.throwawayKey("secp256k1");
    const e = cloudEnv(parseArgs(["cloud", "login", `--url=${cloud.url}`, `--key=${key.pemPath}`, "--algorithm=secp256k1"]), {
      CASCET_CLOUD_SESSION_FILE: join(dir, "secp.json"),
    });
    assert.equal((await login(e)).publicKey, key.publicKey);
  });

  it("refuses to sign for another network", async () => {
    const key = testing.throwawayKey();
    await assert.rejects(login(env(key, { CASCET_CLOUD_NETWORK: "mainnet" })), /refusing to sign/);
  });

  it("refuses http to a non-loopback host, and a missing URL", () => {
    assert.throws(() => cloudEnv(parseArgs(["cloud", "login", "--url=http://cloud.example.com"]), {}), /https/);
    assert.throws(() => cloudEnv(parseArgs(["cloud", "login"]), {}), /CASCET_CLOUD_URL/);
    assert.equal(cloudEnv(parseArgs(["cloud", "login", "--url=https://cloud.example.com/"]), {}).url, "https://cloud.example.com");
  });

  it("server errors become CLI errors; agentFetch signs requests", async () => {
    const key = testing.throwawayKey();
    await assert.rejects(cloudFetch(env(key), "GET", "/v1/nothing-here"), /not found \(HTTP 404\)/);
    await assert.rejects(agentFetch({ ...env(key), team: "team_1" }, "GET", "/v1/agents/me/policy?team=team_1"), /HTTP 404/);
  });
});
