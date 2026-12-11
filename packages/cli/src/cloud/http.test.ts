import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "../args.js";
import { agentFetch, cloudEnv, cloudFetch, login, type CloudEnv } from "./http.js";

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
    assert.equal(statSync(e.sessionFile).mode & 0o777, 0o600);
    assert.equal(statSync(join(dir, "session")).mode & 0o777, 0o700);
    const cache = JSON.parse(readFileSync(e.sessionFile, "utf8")) as Record<string, { token: string }>;
    assert.equal(cache[`${cloud.url}|${key.publicKey}`]?.token, first.token);
    const second = await login(e);
    assert.equal(second.reused, true);
    assert.equal(second.token, first.token);
    const me = await cloudFetch<{ publicKey: string }>(e, "GET", "/v1/me");
    assert.equal(me.publicKey, key.publicKey);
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
