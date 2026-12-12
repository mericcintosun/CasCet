import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signCasperText, signInText, type CloudKeyAlgorithm } from "@cascet/client";
import type { EnvSource, PaymentReceipt } from "@cascet/core";
import casperSdk from "casper-js-sdk";
import { parseCloudConfig, type CloudConfig } from "./config.js";
import { startCloud, type RunningCloud, type StartCloudOptions } from "./server.js";

/** Test helpers for every cloud test (offline; throwaway keys only). */

export const TEST_REVENUE = `00${"aa".repeat(32)}`;
export const TEST_WCSPR = "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";
/** A price for every SKU: a mainnet config needs them all. */
export const TEST_MAINNET_PRICES: Record<string, string> = Object.fromEntries(
  ["hosted_gateway_month", "team_month", "support_month", "credit_small", "credit_large", "setup_quickstart", "setup_full", "support_block_5h"].map(
    sku => [sku, "$1"],
  ),
);

export interface ThrowawayKey {
  algorithm: CloudKeyAlgorithm;
  /** PEM file (0600) in a fresh temp directory. */
  pemPath: string;
  pem: string;
  publicKey: string;
  /** "00" + account hash. */
  accountHash: string;
}

export function throwawayKey(algorithm: CloudKeyAlgorithm = "ed25519"): ThrowawayKey {
  const { KeyAlgorithm, PrivateKey } = casperSdk;
  const key = PrivateKey.generate(algorithm === "secp256k1" ? KeyAlgorithm.SECP256K1 : KeyAlgorithm.ED25519);
  const pem = key.toPem();
  const dir = mkdtempSync(join(tmpdir(), "cascet-cloud-key-"));
  const pemPath = join(dir, "secret_key.pem");
  writeFileSync(pemPath, pem, { mode: 0o600 });
  const publicKey = key.publicKey.toHex().toLowerCase();
  return { algorithm, pemPath, pem, publicKey, accountHash: `00${key.publicKey.accountHash().toHex().toLowerCase()}` };
}

/** A complete testnet config input with a temp dataDir (override any top-level field). */
export function testCloudConfigInput(dataDir: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    network: "casper:casper-test",
    listen: { host: "127.0.0.1", port: 0 },
    publicOrigin: "http://127.0.0.1:4600",
    dataDir,
    adminPublicKeys: [],
    revenue: { payTo: TEST_REVENUE },
    facilitator: { url: "http://127.0.0.1:9" },
    assets: { wcspr: { tokensPerUsd: "585", rateSetAt: new Date().toISOString(), rateMaxAgeHours: 168 } },
    ...overrides,
  };
}

export interface TempCloud extends RunningCloud {
  config: CloudConfig;
  dataDir: string;
  adminKey: ThrowawayKey;
}

/** A free TCP port on 127.0.0.1 (listen on 0, read it, close). */
export async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>(resolve => server.close(() => resolve()));
  return port;
}

/**
 * Start the service on a free 127.0.0.1 port whose URL is also its publicOrigin
 * (so signed texts and 402 resources name the URL clients use), with a temp
 * dataDir, a testnet config and a fresh admin key. `close()` also deletes the
 * dataDir. The sign-in and session rate limits are raised (opts.authPerMinute,
 * opts.authNetworkPerMinute and opts.sessionPerMinute to test them).
 */
export async function tempCloud(
  overrides: Record<string, unknown> = {},
  opts: StartCloudOptions & { env?: EnvSource } = {},
): Promise<TempCloud> {
  const dataDir = mkdtempSync(join(tmpdir(), "cascet-cloud-test-"));
  const adminKey = throwawayKey("ed25519");
  const env = opts.env ?? {};
  const port = await freePort();
  const config = parseCloudConfig(
    testCloudConfigInput(dataDir, {
      listen: { host: "127.0.0.1", port },
      publicOrigin: `http://127.0.0.1:${port}`,
      adminPublicKeys: [adminKey.publicKey],
      ...overrides,
    }),
    env,
  );
  const running = await startCloud(config, env, { authPerMinute: 10_000, authNetworkPerMinute: 10_000, sessionPerMinute: 10_000, ...opts });
  return {
    ...running,
    config,
    dataDir,
    adminKey,
    close: async () => {
      await running.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`POST ${url} answered ${res.status}: ${JSON.stringify(json)}`);
  return json;
}

/** Sign in with `key` and return the bearer token. */
export async function signIn(cloud: Pick<RunningCloud, "url">, key: ThrowawayKey): Promise<string> {
  const ch = await postJson(`${cloud.url}/v1/auth/challenge`, { publicKey: key.publicKey });
  const text = signInText({
    origin: String(ch.origin),
    network: String(ch.network),
    publicKey: key.publicKey,
    nonce: String(ch.nonce),
    issued: String(ch.issued),
    expires: String(ch.expires),
  });
  const signature = signCasperText(key.pem, key.algorithm, text);
  const verified = await postJson(`${cloud.url}/v1/auth/verify`, { publicKey: key.publicKey, nonce: ch.nonce, signature });
  return String(verified.token);
}

/** A settled receipt as the billing gateway would record it (override any field). */
export function fakeSettledReceipt(partial: Partial<PaymentReceipt> = {}): PaymentReceipt {
  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    network: "casper:casper-test",
    server: "cascet-billing",
    tool: "hosted_gateway_month",
    payer: `00${randomBytes(32).toString("hex")}`,
    payTo: TEST_REVENUE,
    amountRaw: "5850000000",
    asset: TEST_WCSPR,
    assetSymbol: "WCSPR",
    priceUsd: "$0.01",
    txHash: randomBytes(32).toString("hex"),
    status: "settled",
    nonce: randomBytes(32).toString("hex"),
    settledBy: "facilitator",
    ...partial,
  };
}
