import { randomBytes } from "node:crypto";
import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import {
  keyFileWarnings,
  publicKeyFromPem,
  signAgentRequest,
  signCasperText,
  signInText,
  type CloudKeyAlgorithm,
} from "@cascet/client";
import { isLoopbackHostname } from "@cascet/core";
import { CliError, type ParsedArgs } from "../args.js";

/** Flags every `cascet cloud ...` command accepts. */
export const CLOUD_COMMON_FLAGS = Object.freeze({
  "--url": "value",
  "--key": "value",
  "--algorithm": "value",
  "--network": "value",
  "--payto": "value",
} as const);

export interface CloudEnv {
  /** CasCet Cloud origin, e.g. https://cloud.example.com (no trailing slash). */
  url: string;
  /** PEM private key of the account (read only to sign texts locally). */
  keyPath?: string;
  keyAlgorithm: CloudKeyAlgorithm;
  network: string;
  /** CasCet's revenue account the buyer expects to pay (never trusted from the server alone). */
  payTo?: string;
  /** Session cache file (default ~/.cascet/cloud-session.json). */
  sessionFile: string;
}

const NETWORKS: Record<string, string> = {
  testnet: "casper:casper-test",
  "casper:casper-test": "casper:casper-test",
  mainnet: "casper:casper",
  "casper:casper": "casper:casper",
};

export const CLOUD_TIMEOUT_MS = 30_000;
/** A cached token is reused until this long before it expires. */
const REUSE_MARGIN_MS = 5 * 60_000;

/** Check a CasCet Cloud URL: https, or http only to this machine; returns its origin. */
export function cloudOrigin(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CliError(`CasCet Cloud URL is not a URL: ${JSON.stringify(raw.slice(0, 100))}`);
  }
  if (url.username || url.password) throw new CliError("CasCet Cloud URL must not carry a user name or password");
  if (url.protocol === "https:") return url.origin;
  if (url.protocol === "http:" && (isLoopbackHostname(url.hostname) || url.hostname === "localhost")) return url.origin;
  throw new CliError(`CasCet Cloud URL must be https:// (http:// only to 127.0.0.1 or localhost): got ${url.protocol}//${url.host}`);
}

export function cloudEnv(args: Pick<ParsedArgs, "flags">, env: NodeJS.ProcessEnv = process.env): CloudEnv {
  const flag = (name: string) => {
    const value = args.flags.get(name);
    return value === undefined || value === "" ? undefined : value;
  };
  const rawUrl = flag("--url") ?? env.CASCET_CLOUD_URL;
  if (!rawUrl) throw new CliError("set the CasCet Cloud URL: --url=https://... or CASCET_CLOUD_URL");
  const url = cloudOrigin(rawUrl);
  const keyPath = flag("--key") ?? env.CASCET_CLOUD_KEY_PATH;
  if (keyPath) {
    for (const warning of keyFileWarnings(keyPath, { cwd: process.cwd(), home: homedir() })) console.error(`⚠️  ${warning}`);
  }
  const algorithm = (flag("--algorithm") ?? env.CASCET_CLOUD_KEY_ALGO ?? "ed25519").toLowerCase();
  if (algorithm !== "ed25519" && algorithm !== "secp256k1") throw new CliError(`--algorithm must be ed25519 or secp256k1, not ${algorithm}`);
  const rawNetwork = flag("--network") ?? env.CASCET_CLOUD_NETWORK ?? "casper:casper-test";
  const network = NETWORKS[rawNetwork];
  if (!network) throw new CliError(`--network must be testnet, mainnet or a Casper CAIP-2 id, not ${rawNetwork}`);
  const payTo = flag("--payto") ?? env.CASCET_CLOUD_PAYTO;
  return {
    url,
    keyPath,
    keyAlgorithm: algorithm,
    network,
    payTo: payTo?.trim().toLowerCase(),
    sessionFile: env.CASCET_CLOUD_SESSION_FILE ?? join(homedir(), ".cascet", "cloud-session.json"),
  };
}

export function readPem(env: Pick<CloudEnv, "keyPath">): string {
  if (!env.keyPath) throw new CliError("set your key: --key=/path/to/secret_key.pem or CASCET_CLOUD_KEY_PATH");
  try {
    return readFileSync(env.keyPath, "utf8");
  } catch (err) {
    throw new CliError(`cannot read the key file ${env.keyPath}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
  }
}

/**
 * The session cache (default ~/.cascet/cloud-session.json, 0600) maps
 * "<origin>|<public key>" to the bearer token CasCet Cloud issued at sign-in
 * for that origin and key. A cached token is only ever sent back to the origin
 * it was issued by. The file never holds key material.
 */
interface CachedSession {
  token: string;
  expiresAt: string;
  accountId?: string;
}

type SessionCache = Record<string, CachedSession>;

/** The cache is small (one entry per origin and key); a larger file is not read. */
export const MAX_SESSION_CACHE_BYTES = 64 * 1024;
/** A bearer token as the server accepts it (it issues 43 base64url characters). */
const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/;
const PUBLIC_KEY_RE = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;
const ACCOUNT_ID_RE = /^acc_[0-9a-f]{16}$/;

/** One cache entry rebuilt from its checked fields, or undefined when the key, the token or the expiry is off. */
function checkedEntry(key: string, value: unknown): CachedSession | undefined {
  const bar = key.lastIndexOf("|");
  if (bar < 0 || !PUBLIC_KEY_RE.test(key.slice(bar + 1))) return undefined;
  const origin = key.slice(0, bar);
  try {
    if (cloudOrigin(origin) !== origin) return undefined;
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const { token, expiresAt, accountId } = value as Record<string, unknown>;
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return undefined;
  if (typeof expiresAt !== "string" || expiresAt.length > 40 || !Number.isFinite(Date.parse(expiresAt))) return undefined;
  return { token, expiresAt, ...(typeof accountId === "string" && ACCOUNT_ID_RE.test(accountId) ? { accountId } : {}) };
}

/**
 * Read the session cache through one open file: a regular file of at most
 * MAX_SESSION_CACHE_BYTES holding a JSON object. Only entries whose origin, public
 * key, token and expiry check out are kept; anything else is dropped (the next
 * sign-in rewrites the file).
 */
function readCache(file: string): SessionCache {
  let text: string;
  try {
    const fd = openSync(file, "r");
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.size > MAX_SESSION_CACHE_BYTES) return {};
      text = readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
  } catch {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  const cache: SessionCache = {};
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return cache;
  for (const [key, value] of Object.entries(parsed)) {
    const entry = checkedEntry(key, value);
    if (entry) cache[key] = entry;
  }
  return cache;
}

/** Replace the cache whole: a new 0600 file next to it, renamed over the old one, so it is never readable by others. */
function writeCache(file: string, cache: SessionCache): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify(cache, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    renameSync(tmp, file);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

const cacheKey = (url: string, publicKey: string) => `${url}|${publicKey}`;

export async function request(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS) });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    throw new CliError(name === "TimeoutError" ? `CasCet Cloud did not answer within ${CLOUD_TIMEOUT_MS / 1000} s` : `cannot reach CasCet Cloud: ${String(err)}`);
  }
  if (res.status >= 300 && res.status < 400) throw new CliError(`CasCet Cloud answered a redirect (HTTP ${res.status}); refusing to follow it`);
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    if (!res.ok) throw new CliError(`CasCet Cloud answered HTTP ${res.status}`);
    throw new CliError("CasCet Cloud answered something that is not JSON");
  }
  if (!res.ok) {
    const error = body.error as { message?: unknown; code?: unknown } | string | undefined;
    const message = typeof error === "string" ? error : typeof error?.message === "string" ? error.message : `HTTP ${res.status}`;
    throw new CliError(`CasCet Cloud: ${message.slice(0, 300)} (HTTP ${res.status})`);
  }
  return { status: res.status, body };
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  publicKey: string;
  reused: boolean;
}

/**
 * Sign in: ask for a challenge, check what the server says (origin, network,
 * expiry), build the sign-in text locally, sign it, and cache the token
 * (0600) until 5 minutes before it expires.
 */
export async function login(env: CloudEnv, opts: { force?: boolean } = {}): Promise<LoginResult> {
  const pem = readPem(env);
  const publicKey = publicKeyFromPem(pem, env.keyAlgorithm);
  const key = cacheKey(env.url, publicKey);
  const cache = readCache(env.sessionFile);
  const cached = cache[key];
  if (!opts.force && cached && Date.parse(cached.expiresAt) - Date.now() > REUSE_MARGIN_MS) {
    return { token: cached.token, expiresAt: cached.expiresAt, publicKey, reused: true };
  }
  const json = { "content-type": "application/json", accept: "application/json" };
  const ch = (await request(`${env.url}/v1/auth/challenge`, { method: "POST", headers: json, body: JSON.stringify({ publicKey }) })).body;
  const nonce = String(ch.nonce ?? "");
  const issued = String(ch.issued ?? "");
  const expires = String(ch.expires ?? "");
  if (ch.origin !== env.url) throw new CliError(`the server signs in for ${String(ch.origin).slice(0, 100)}, not ${env.url}; refusing to sign`);
  if (ch.network !== env.network) throw new CliError(`the server is on ${String(ch.network).slice(0, 40)}, not ${env.network}; refusing to sign`);
  if (!/^[0-9a-f]{32}$/.test(nonce)) throw new CliError("the server sent an invalid sign-in nonce; refusing to sign");
  const now = Date.now();
  const issuedMs = Date.parse(issued);
  const expiresMs = Date.parse(expires);
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expiresMs) || expiresMs <= now || expiresMs - now > 10 * 60_000 || issuedMs > now + 2 * 60_000) {
    throw new CliError("the sign-in challenge has an odd time window (check your clock); refusing to sign");
  }
  const text = signInText({ origin: env.url, network: env.network, publicKey, nonce, issued, expires });
  const signature = signCasperText(pem, env.keyAlgorithm, text);
  const verified = (await request(`${env.url}/v1/auth/verify`, { method: "POST", headers: json, body: JSON.stringify({ publicKey, nonce, signature }) })).body;
  const token = String(verified.token ?? "");
  const expiresAt = String(verified.expiresAt ?? "");
  if (!token || !Number.isFinite(Date.parse(expiresAt))) throw new CliError("CasCet Cloud sent no session token");
  cache[key] = { token, expiresAt, accountId: typeof verified.accountId === "string" ? verified.accountId : undefined };
  writeCache(env.sessionFile, cache);
  return { token, expiresAt, publicKey, reused: false };
}

/** The cached session for this URL and key, if any (no network). */
export function cachedSession(env: CloudEnv): { token: string; publicKey: string } | undefined {
  if (!env.keyPath) return undefined;
  const publicKey = publicKeyFromPem(readPem(env), env.keyAlgorithm);
  const cached = readCache(env.sessionFile)[cacheKey(env.url, publicKey)];
  return cached && Date.parse(cached.expiresAt) > Date.now() ? { token: cached.token, publicKey } : undefined;
}

/** Forget the cached session for this URL and key. */
export function dropSession(env: CloudEnv): void {
  if (!env.keyPath) return;
  const publicKey = publicKeyFromPem(readPem(env), env.keyAlgorithm);
  const cache = readCache(env.sessionFile);
  if (cache[cacheKey(env.url, publicKey)]) {
    delete cache[cacheKey(env.url, publicKey)];
    writeCache(env.sessionFile, cache);
  }
}

/** A JSON request with the session's bearer token (signs in first when needed). */
export async function cloudFetch<T = Record<string, unknown>>(env: CloudEnv, method: string, path: string, body?: unknown): Promise<T> {
  const { token } = await login(env);
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  try {
    return (await request(`${env.url}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })).body as T;
  } catch (err) {
    if (err instanceof CliError && /\(HTTP 401\)$/.test(err.message)) dropSession(env);
    throw err;
  }
}

/** An agent-signed request (no session): the key signs method, path, body hash, time and nonce. */
export async function agentFetch<T = Record<string, unknown>>(
  env: CloudEnv & { team: string },
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const pem = readPem(env);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const signed = signAgentRequest({ pem, algorithm: env.keyAlgorithm, origin: env.url, team: env.team, method, path, body: payload ?? "" });
  const headers: Record<string, string> = { ...signed, accept: "application/json" };
  if (payload !== undefined) headers["content-type"] = "application/json";
  return (await request(`${env.url}${path}`, { method: method.toUpperCase(), headers, body: payload })).body as T;
}
