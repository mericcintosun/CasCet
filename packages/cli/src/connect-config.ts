import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { NETWORK_CASPER_MAINNET, NETWORK_CASPER_TESTNET } from "@cascet/core";
import {
  ACCEPT_TOOL_CHANGES_FLAG,
  createTeamGate,
  keyFileWarnings,
  normalizeAcceptDigests,
  normalizeAllowedPayTo,
  normalizeAssetHash,
  normalizeNetworks,
  normalizePreferStyles,
  parseRawAmount,
  type BridgeOptions,
  type PayingFetchOptions,
} from "@cascet/client";
import { CliError } from "./args.js";

/** Everything `cascet connect` needs, resolved and validated from env vars and flags. */
export interface ConnectConfig {
  url: string;
  paying: Omit<PayingFetchOptions, "onPayment" | "logger">;
  bridge: BridgeOptions & { timeoutMs: number; toolPins: { path: string; acceptDigests: string[] } };
  /** Warnings and notices to print before the bridge starts. */
  notices: string[];
  /** One-line startup summary. */
  summary: string;
}

export interface ConnectInputs {
  url: string | undefined;
  env: Readonly<Record<string, string | undefined>>;
  /** Flags by name, as parseArgs returns them (value after "=", or undefined). */
  flags: ReadonlyMap<string, string | undefined>;
  cwd: string;
  home: string;
  /** File existence check, for tests. */
  exists?: (path: string) => boolean;
}

export const CONNECT_USAGE =
  "usage: cascet connect <gateway-mcp-url> [--allow-any-seller] [--allow-unlimited-budget] [--accept-tool-changes=<sha256>,...]";

/**
 * Default deadline of `cascet connect` per forwarded call (CASCET_TIMEOUT_MS).
 * Longer than the library's 30 s on purpose: a paid tools/call includes the
 * on-chain settlement, and a deadline that fires after the payment was sent
 * leaves the call paid but unanswered. With its default timeouts a gateway
 * answers a paid call within 185 s (longestPaidCallMs: 5 s hosted preflight,
 * 15 s verify, 60 s tool, 90 s settle, 15 s on-chain check), or 190 s when one
 * of its tools settles before it runs (plus the upstream ping before that
 * settlement, at most 5 s); this leaves at least 10 s for the network.
 */
export const DEFAULT_CONNECT_TIMEOUT_MS = 200_000;

/**
 * Resolve `cascet connect` settings. Spending controls are mandatory: the payee
 * and token allowlists unless --allow-any-seller (CASCET_ALLOW_ANY_SELLER=1),
 * and the per-call and session budgets unless --allow-unlimited-budget
 * (CASCET_ALLOW_UNLIMITED_BUDGET=1). Every value is validated here, so a typo
 * fails at startup instead of being ignored.
 */
export function resolveConnectConfig(input: ConnectInputs): ConnectConfig {
  const { env, flags } = input;
  const exists = input.exists ?? existsSync;
  if (!input.url) throw new CliError(CONNECT_USAGE);
  const url = checkGatewayUrl(input.url);

  const rawKeyPath = value(env.CASCET_KEY_PATH);
  if (!rawKeyPath) throw new CliError("CASCET_KEY_PATH (path to the buyer wallet's PEM private key) is required");
  // MCP hosts start the bridge from an unpredictable working directory, so show the resolved path.
  const keyPath = isAbsolute(rawKeyPath) ? rawKeyPath : resolve(input.cwd, rawKeyPath);
  if (!exists(keyPath)) throw new CliError(`CASCET_KEY_PATH: no file at ${keyPath} (use an absolute path in MCP host configs)`);
  // Whatever else can read the key can sign outside the limits below (PRODUCT-12).
  const keyWarnings = keyFileWarnings(keyPath, { cwd: input.cwd, home: input.home });

  const keyAlgorithm = value(env.CASCET_KEY_ALGO) ?? "ed25519";
  if (keyAlgorithm !== "ed25519" && keyAlgorithm !== "secp256k1") {
    throw new CliError(`CASCET_KEY_ALGO must be "ed25519" or "secp256k1"; got "${keyAlgorithm}"`);
  }

  const networks = attribute("CASCET_NETWORK", () => normalizeNetworks(list(env.CASCET_NETWORK) ?? [NETWORK_CASPER_TESTNET]));

  const allowAnySeller = flags.has("--allow-any-seller") || isSet(env.CASCET_ALLOW_ANY_SELLER);
  const allowedPayTo = list(env.CASCET_ALLOWED_PAYTO);
  const allowedAssets = list(env.CASCET_ALLOWED_ASSETS);
  const missingAllowlists = [
    allowedPayTo ? undefined : "CASCET_ALLOWED_PAYTO",
    allowedAssets ? undefined : "CASCET_ALLOWED_ASSETS",
  ].filter((name): name is string => name !== undefined);
  if (missingAllowlists.length > 0 && !allowAnySeller) {
    throw new CliError(
      `${missingAllowlists.join(" and ")} ${missingAllowlists.length > 1 ? "are" : "is"} required: list the payTo account ` +
        "hash(es) and the token package hash(es) you intend to pay, comma-separated (get a seller's payTo with " +
        '"cascet account-hash <public-key>"). To pay any seller anyway, pass --allow-any-seller or set CASCET_ALLOW_ANY_SELLER=1.',
    );
  }
  // A contract-package payee is refused too: no facilitator can settle one today (CONTRACT_PAYEE_REASON).
  for (const payTo of allowedPayTo ?? []) attribute("CASCET_ALLOWED_PAYTO", () => normalizeAllowedPayTo(payTo));
  for (const asset of allowedAssets ?? []) attribute("CASCET_ALLOWED_ASSETS", () => normalizeAssetHash(asset));

  const allowUnlimited = flags.has("--allow-unlimited-budget") || isSet(env.CASCET_ALLOW_UNLIMITED_BUDGET);
  const maxPerCallRaw = value(env.CASCET_MAX_PER_CALL);
  const maxSessionRaw = value(env.CASCET_MAX_SESSION);
  const missingBudgets = [
    maxPerCallRaw ? undefined : "CASCET_MAX_PER_CALL",
    maxSessionRaw ? undefined : "CASCET_MAX_SESSION",
  ].filter((name): name is string => name !== undefined);
  if (missingBudgets.length > 0 && !allowUnlimited) {
    throw new CliError(
      `${missingBudgets.join(" and ")} ${missingBudgets.length > 1 ? "are" : "is"} required: set the largest single payment ` +
        "and the session total per token, in raw token units (e.g. 1000000000 = 1 token with 9 decimals). " +
        "To run without limits anyway, pass --allow-unlimited-budget or set CASCET_ALLOW_UNLIMITED_BUDGET=1.",
    );
  }
  if (maxPerCallRaw !== undefined) parseRawAmount(maxPerCallRaw, "CASCET_MAX_PER_CALL");
  if (maxSessionRaw !== undefined) parseRawAmount(maxSessionRaw, "CASCET_MAX_SESSION");

  // Optional order of preference between authorization styles when a gateway offers several
  // tokens; it only orders the options the allowlists and budgets accept.
  const preferStyles = asCliError(() => normalizePreferStyles(list(env.CASCET_PREFER_STYLES), "CASCET_PREFER_STYLES"));

  // Optional team mode: a signed team policy, checked by this bridge, can only make the limits above stricter.
  const team = resolveTeam(env, input.cwd, input.home);
  const timeoutMs = parseTimeout(env.CASCET_TIMEOUT_MS, team ? TEAM_DEADLINE_EXTRA_MS : 0);
  const acceptDigests = parseAcceptDigests(flags);
  const pinsSetting = value(env.CASCET_TOOL_PINS);
  const pinsPath = pinsSetting ? expandPath(pinsSetting, input.cwd, input.home) : join(input.home, ".cascet", "tool-pins.json");

  // No closing period: a warning can end with a command to copy.
  const notices: string[] = keyWarnings.map(warning => `[cascet] WARNING: CASCET_KEY_PATH: ${warning}`);
  if (networks.includes(NETWORK_CASPER_MAINNET)) {
    notices.push("[cascet] MAINNET payments enabled (casper:casper): these are real funds.");
  }
  if (allowAnySeller && missingAllowlists.length > 0) {
    notices.push(
      `[cascet] WARNING: --allow-any-seller: ${missingAllowlists.join(" and ")} not set, so this bridge pays any ` +
        "payee and/or token the gateway names. A hostile or MITM'd gateway can redirect your payments.",
    );
  }
  if (allowUnlimited && missingBudgets.length > 0) {
    notices.push(
      `[cascet] WARNING: --allow-unlimited-budget: ${missingBudgets.join(" and ")} not set, so the agent can spend ` +
        "without that limit.",
    );
  }
  if (acceptDigests.length > 0) {
    notices.push(
      `[cascet] NOTICE: ${ACCEPT_TOOL_CHANGES_FLAG}: ${acceptDigests.length} reviewed definition(s) will be pinned if the ` +
        "gateway serves them in this run; every other change stays quarantined. Remove the flag once they are pinned.",
    );
  }

  const paying: ConnectConfig["paying"] = {
    privateKeyPath: keyPath,
    keyAlgorithm,
    networks,
    ...(allowedPayTo ? { allowedPayTo } : {}),
    ...(allowedAssets ? { allowedAssets } : {}),
    ...(preferStyles ? { preferStyles } : {}),
    budget: {
      ...(maxPerCallRaw !== undefined ? { maxPerCallRaw } : {}),
      ...(maxSessionRaw !== undefined ? { maxSessionRaw } : {}),
    },
    timeoutMs,
  };
  if (team) {
    // The gate reads no file and makes no request until the first payment (or `cascet team status`).
    paying.gates = [
      createTeamGate({
        url: team.url,
        team: team.id,
        pinnedKeys: team.keys,
        dir: team.dir,
        keyPath,
        keyAlgorithm,
        ...(team.minVersion !== undefined ? { minVersion: team.minVersion } : {}),
        ...(team.strict ? { strict: true } : {}),
        local: {
          networks,
          ...(allowedPayTo ? { allowedPayTo: allowedPayTo.map(payTo => normalizeAllowedPayTo(payTo)) } : {}),
          ...(allowedAssets ? { allowedAssets: allowedAssets.map(asset => normalizeAssetHash(asset)) } : {}),
          ...(maxPerCallRaw !== undefined ? { maxPerCallRaw: BigInt(maxPerCallRaw) } : {}),
        },
      }),
    ];
  }
  const summary =
    `[cascet] bridge up → ${url} | key ${keyPath} | networks ${networks.join(", ")} | ` +
    `payTo ${allowedPayTo ? `${allowedPayTo.length} allowlisted` : "ANY"} | assets ${allowedAssets ? `${allowedAssets.length} allowlisted` : "ANY"} | ` +
    (preferStyles ? `prefer ${preferStyles.join(" > ")} | ` : "") +
    `budget per-call=${maxPerCallRaw ?? "unlimited"}, per-run=${maxSessionRaw ?? "unlimited"} (per asset) | ` +
    `timeout ${timeoutMs} ms | tool pins ${pinsPath}` +
    (acceptDigests.length > 0 ? ` (accepting ${acceptDigests.length} reviewed definition(s))` : "") +
    (team ? ` | team ${team.id} (policy checked by this bridge; stricter only)` : "");

  return { url, paying, bridge: { timeoutMs, toolPins: { path: pinsPath, acceptDigests } }, notices, summary };
}

/**
 * `--accept-tool-changes=<sha256>[,<sha256>...]`: the digests of the reviewed
 * definitions to pin. A bare flag is refused: accepting "whatever changed"
 * would also accept every later change while the flag stays in a host config.
 */
function parseAcceptDigests(flags: ReadonlyMap<string, string | undefined>): string[] {
  if (!flags.has(ACCEPT_TOOL_CHANGES_FLAG)) return [];
  const digests = (flags.get(ACCEPT_TOOL_CHANGES_FLAG) ?? "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  if (digests.length === 0) {
    throw new CliError(
      `${ACCEPT_TOOL_CHANGES_FLAG} needs the sha256 of each definition you reviewed and accept: ` +
        `${ACCEPT_TOOL_CHANGES_FLAG}=<sha256>[,<sha256>...]. The cascet connect log prints the exact flag next to ` +
        "each quarantined tool; any change you do not list stays quarantined.",
    );
  }
  return attribute(ACCEPT_TOOL_CHANGES_FLAG, () => normalizeAcceptDigests(digests));
}

/**
 * A remote gateway over plain http:// can be MITM'd to inject a 402 that
 * redirects the payment, so TLS is required off loopback.
 */
export function checkGatewayUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CliError(`invalid gateway URL: ${raw}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new CliError(`unsupported gateway URL scheme ${url.protocol} (use https://)`);
  }
  // URL.hostname keeps the brackets of an IPv6 literal ("[::1]").
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  const loopback = host === "localhost" || host === "::1" || /^127(\.\d{1,3}){3}$/.test(host);
  if (url.protocol === "http:" && !loopback) {
    throw new CliError(`refusing insecure http:// to remote host ${url.hostname}: use https:// (a MITM could redirect your payment)`);
  }
  return url.href;
}

function attribute<T>(name: string, run: () => T): T {
  return asCliError(run, `${name}: `);
}

function asCliError<T>(run: () => T, prefix = ""): T {
  try {
    return run();
  } catch (err) {
    throw new CliError(`${prefix}${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Extra default deadline in team mode: an approval or claim call can take up to 3 s before signing. */
export const TEAM_DEADLINE_EXTRA_MS = 3_000;

const TEAM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const PUBLIC_KEY = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;

export interface TeamSettings {
  url: string;
  id: string;
  keys: string[];
  dir: string;
  /** CASCET_TEAM_MIN_VERSION: refuse policies older than this, even on a fresh install. */
  minVersion?: number;
  /** CASCET_TEAM_STRICT=1: only the pinned keys may sign a policy. */
  strict?: boolean;
}

/**
 * CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS: all three or none.
 * CASCET_TEAM_DIR is optional (default ~/.cascet/team).
 */
export function resolveTeam(env: ConnectInputs["env"], cwd: string, home: string): TeamSettings | undefined {
  const rawUrl = value(env.CASCET_TEAM_URL);
  const id = value(env.CASCET_TEAM_ID);
  const keys = list(env.CASCET_TEAM_KEYS);
  const set = [rawUrl, id, keys].filter(item => item !== undefined).length;
  if (set === 0) {
    if (value(env.CASCET_TEAM_DIR)) throw new CliError("CASCET_TEAM_DIR is set but CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS are not");
    return undefined;
  }
  if (set < 3) {
    throw new CliError(
      "team mode needs all of CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS (the team admin public keys you trust), or none of them",
    );
  }
  let url: URL;
  try {
    url = new URL(checkGatewayUrl(rawUrl!));
  } catch (err) {
    throw new CliError(`CASCET_TEAM_URL: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (url.search || url.hash) throw new CliError("CASCET_TEAM_URL must not carry a query or fragment");
  if (!TEAM_ID.test(id!)) throw new CliError("CASCET_TEAM_ID must be 1-64 letters, digits, '-' or '_'");
  const normalized = keys!.map(key => key.toLowerCase());
  for (const key of normalized) {
    if (!PUBLIC_KEY.test(key)) {
      throw new CliError(`CASCET_TEAM_KEYS: ${JSON.stringify(key.slice(0, 80))} is not a Casper public key ("01" + 64 hex or "02" + 66 hex)`);
    }
  }
  const dirSetting = value(env.CASCET_TEAM_DIR);
  const dir = dirSetting ? expandPath(dirSetting, cwd, home) : join(home, ".cascet", "team");
  const minRaw = value(env.CASCET_TEAM_MIN_VERSION);
  if (minRaw !== undefined && !/^[0-9]{1,9}$/.test(minRaw)) throw new CliError("CASCET_TEAM_MIN_VERSION must be a whole number (the lowest team policy version to accept)");
  const strictRaw = value(env.CASCET_TEAM_STRICT);
  if (strictRaw !== undefined && strictRaw !== "0" && strictRaw !== "1") throw new CliError("CASCET_TEAM_STRICT must be 1 (pinned keys only) or 0");
  return {
    url: url.href.replace(/\/+$/, ""),
    id: id!,
    keys: [...new Set(normalized)],
    dir,
    ...(minRaw !== undefined ? { minVersion: Number(minRaw) } : {}),
    ...(strictRaw === "1" ? { strict: true } : {}),
  };
}

function parseTimeout(raw: string | undefined, extraDefaultMs = 0): number {
  const text = value(raw);
  if (text === undefined) return DEFAULT_CONNECT_TIMEOUT_MS + extraDefaultMs;
  const ms = /^[0-9]{1,10}$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 2_147_483_647) {
    throw new CliError(`CASCET_TIMEOUT_MS must be a whole number of milliseconds (e.g. 200000); got "${text}"`);
  }
  return ms;
}

function expandPath(path: string, cwd: string, home: string): string {
  if (path === "~") return home;
  if (path.startsWith("~/")) return join(home, path.slice(2));
  return isAbsolute(path) ? path : resolve(cwd, path);
}

function list(raw: string | undefined): string[] | undefined {
  const items = raw
    ?.split(",")
    .map(item => item.trim())
    .filter(Boolean);
  return items && items.length > 0 ? items : undefined;
}

function value(raw: string | undefined): string | undefined {
  const text = raw?.trim();
  return text ? text : undefined;
}

function isSet(raw: string | undefined): boolean {
  return ["1", "true", "yes"].includes(raw?.trim().toLowerCase() ?? "");
}
