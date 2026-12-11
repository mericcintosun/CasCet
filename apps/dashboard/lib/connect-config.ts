/**
 * Buyer-side `cascet connect` configuration generator for the /connect page:
 * env vars, a copy-paste shell command, a `claude mcp add` line, an MCP client
 * config (the `mcpServers` shape of Cursor, Claude Desktop and Claude Code),
 * the safety warnings, the reviewed presets and the live-price hints. Pure,
 * unit-tested, and safe to import in client components (no @cascet/core:
 * lib/connect-tokens.ts reads it on the server).
 *
 * Env var names follow the CLI (packages/cli): CASCET_KEY_PATH, CASCET_KEY_ALGO,
 * CASCET_NETWORK, CASCET_ALLOWED_PAYTO, CASCET_ALLOWED_ASSETS,
 * CASCET_MAX_PER_CALL, CASCET_MAX_SESSION, CASCET_TOOL_PINS and the explicit
 * opt-outs CASCET_ALLOW_ANY_SELLER / CASCET_ALLOW_UNLIMITED_BUDGET.
 */

import type { KeyConversion, PayeeInput } from "./casper/keys";
import { formatUtcDate } from "./format-date";
import type { GatewayPrices } from "./gateway-prices";
import {
  CONNECT_PRESETS,
  GATEWAYS,
  NETWORK_LABELS,
  OFFICIAL_WCSPR,
  PUBLIC_TEST_PRESET_ID,
  TOKEN_LABELS,
  getConnectPreset,
  type CasperNetwork,
  type ConnectPreset,
  type ConnectPresetId,
  type Gateway,
} from "./gateways";

export const CLI_PACKAGE = "@cascet/cli";
/**
 * The exact @cascet/cli release every command on this site runs: the first
 * one that enforces CASCET_NETWORK, the payee and token allowlists, the
 * budgets and tool pins, and has `account-hash` (SECURITY.md: 0.1.0 is
 * unsupported, and npm marks it deprecated). Never "latest" or an open range:
 * 0.1.0 silently ignores those settings, and an MCP host runs this command with
 * the wallet key at every start, so it must not float to whatever is published
 * next. Raise it on purpose, together with README.md and SECURITY.md.
 */
export const CLI_VERSION = "0.1.1";
export const CLI_SPEC = `${CLI_PACKAGE}@${CLI_VERSION}`;

/**
 * `npx <spec> <args>` as a copy-paste shell line. The spec is shell-quoted, so
 * a range ("^", ">") can never act as a shell operator. `args` must already be
 * shell-safe (quote user input with `shellQuote`).
 */
export function cliCommand(args: string, spec: string = CLI_SPEC): string {
  return `npx ${shellQuote(spec)} ${args}`;
}

/** The pin note under every setup on /connect (npm marks 0.1.0 deprecated: "Unsupported: upgrade to 0.1.1 or later"). */
export const CLI_PIN_NOTE = `0.1.0 is deprecated on npm and ignores these limits; every command pins ${CLI_VERSION}.`;

/**
 * The two networks /connect writes into CASCET_NETWORK. The token hint for each
 * comes from lib/connect-tokens.ts (the official Wrapped CSPR, never CasCet's
 * own token), and nothing a link carries can select mainnet.
 */
export const CONNECT_NETWORKS = {
  testnet: { id: "casper:casper-test", label: NETWORK_LABELS["casper:casper-test"] },
  mainnet: { id: "casper:casper", label: NETWORK_LABELS["casper:casper"] },
} as const satisfies Record<string, { id: CasperNetwork; label: string }>;
export type ConnectNetwork = keyof typeof CONNECT_NETWORKS;

/** The builder's network key for a CAIP-2 id, or null for any other value. */
export function connectNetworkOf(id: string): ConnectNetwork | null {
  if (id === CONNECT_NETWORKS.testnet.id) return "testnet";
  if (id === CONNECT_NETWORKS.mainnet.id) return "mainnet";
  return null;
}

export interface ConnectSettings {
  /** Validated gateway MCP URL (https, or http on loopback). */
  gatewayUrl: string;
  network: ConnectNetwork;
  keyPath: string;
  keyAlgorithm: "ed25519" | "secp256k1";
  /**
   * Seller account hashes in the form `cascet connect` takes: "00" + 64 hex. The CLI refuses a
   * contract package (hash-…) and a raw "01…" (a public key) in CASCET_ALLOWED_PAYTO, so
   * `sellerRow` never produces either.
   */
  allowedPayTo: string[];
  /** Bare 64-hex CEP-18 package hashes. */
  allowedAssets: string[];
  /** Raw token units, positive integer strings. */
  maxPerCallRaw: string | null;
  maxSessionRaw: string | null;
  /** Explicit, visible opt-outs; only emitted when the matching safety field is empty. */
  allowAnySeller: boolean;
  allowUnlimitedBudget: boolean;
  toolPinsPath: string | null;
  /** Key under `mcpServers`. */
  serverName: string;
}

/** One line of the seller allowlist textarea, resolved. */
export interface SellerRow {
  input: string;
  /** "00" + account hash, the only form CASCET_ALLOWED_PAYTO takes; null when the line is not usable. */
  value: string | null;
  note: "account" | "converted from public key" | null;
  /** Why the line is not usable (blocks the output). */
  error: string | null;
  /** A public key whose conversion has not finished yet. */
  pending: boolean;
  /** The key converter could not load; a retry can fix it. */
  retryable: boolean;
}

export const CONTRACT_SELLER_ERROR =
  "contract packages cannot be paid: cascet connect only allowlists account hashes (casper-x402 1.0.0 settles to account hashes); enter the seller's account hash";

/**
 * Resolve one seller line: an account hash is used as is ("00" + hash), a
 * public key once converted (`conversion`), and anything else is an error. A
 * contract package (hash-…, package-hash-…, contract-package-…) is an error
 * too: `cascet connect` refuses it in CASCET_ALLOWED_PAYTO, and no facilitator
 * can settle a payment to one.
 */
export function sellerRow(input: string, parsed: PayeeInput, conversion?: KeyConversion): SellerRow {
  const row = (r: Partial<SellerRow>): SellerRow => ({ input, value: null, note: null, error: null, pending: false, retryable: false, ...r });
  switch (parsed.kind) {
    case "account":
      return row({ value: `00${parsed.hash}`, note: "account" });
    case "package":
      return row({ error: CONTRACT_SELLER_ERROR });
    case "public-key":
      if (!conversion || "pending" in conversion) return row({ pending: true });
      if ("hash" in conversion) return row({ value: `00${conversion.hash}`, note: "converted from public key" });
      return row({ error: conversion.error, retryable: conversion.retryable });
    case "invalid":
      return row({ error: parsed.reason });
    case "empty":
      return row({ error: "empty" });
  }
}

/** The de-duplicated CASCET_ALLOWED_PAYTO list of the usable rows. */
export const allowedPayToOf = (rows: readonly SellerRow[]): string[] => [...new Set(rows.flatMap((r) => (r.value ? [r.value] : [])))];

export const needsSellerOverride = (s: Pick<ConnectSettings, "allowedPayTo" | "allowedAssets">): boolean =>
  s.allowedPayTo.length === 0 || s.allowedAssets.length === 0;

export const needsBudgetOverride = (s: Pick<ConnectSettings, "maxPerCallRaw" | "maxSessionRaw">): boolean =>
  !s.maxPerCallRaw || !s.maxSessionRaw;

/** Ordered env pairs for `cascet connect`. */
export function connectEnv(s: ConnectSettings): Array<[string, string]> {
  const env: Array<[string, string]> = [["CASCET_KEY_PATH", s.keyPath]];
  if (s.keyAlgorithm === "secp256k1") env.push(["CASCET_KEY_ALGO", "secp256k1"]);
  env.push(["CASCET_NETWORK", CONNECT_NETWORKS[s.network].id]);
  if (s.allowedPayTo.length) env.push(["CASCET_ALLOWED_PAYTO", s.allowedPayTo.join(",")]);
  if (s.allowedAssets.length) env.push(["CASCET_ALLOWED_ASSETS", s.allowedAssets.join(",")]);
  if (s.maxPerCallRaw) env.push(["CASCET_MAX_PER_CALL", s.maxPerCallRaw]);
  if (s.maxSessionRaw) env.push(["CASCET_MAX_SESSION", s.maxSessionRaw]);
  if (s.toolPinsPath) env.push(["CASCET_TOOL_PINS", s.toolPinsPath]);
  if (s.allowAnySeller && needsSellerOverride(s)) env.push(["CASCET_ALLOW_ANY_SELLER", "1"]);
  if (s.allowUnlimitedBudget && needsBudgetOverride(s)) env.push(["CASCET_ALLOW_UNLIMITED_BUDGET", "1"]);
  return env;
}

const SHELL_SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;

/** POSIX-shell quoting for copy-paste: safe words stay bare (a leading ~/ keeps its expansion), the rest is single-quoted. */
export function shellQuote(value: string): string {
  if (value === "") return "''";
  if (SHELL_SAFE.test(value)) return value;
  if (value.startsWith("~/") && SHELL_SAFE.test(value.slice(2))) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * A file path as one shell word. A leading "~/" becomes "$HOME" in double
 * quotes, so the shell writes the absolute path into the setup: zsh does not
 * expand ~ after "=" inside an argument (`-e CASCET_KEY_PATH=~/…`), and neither
 * the CLI nor an MCP host expands it in CASCET_KEY_PATH. The rest of the path
 * is quoted as usual, so it can never expand to anything else.
 */
export function shellPath(path: string): string {
  if (!path.startsWith("~/")) return shellQuote(path);
  const rest = path.slice(2);
  if (rest === "") return '"$HOME"/';
  return SHELL_SAFE.test(rest) ? `"$HOME/${rest}"` : `"$HOME"${shellQuote(`/${rest}`)}`;
}

/** The setup as KEY=value shell words, in connectEnv order. */
function shellEnvWords(s: ConnectSettings): string[] {
  return connectEnv(s).map(([k, v]) => `${k}=${k === "CASCET_KEY_PATH" ? shellPath(v) : shellQuote(v)}`);
}

export function buildShellCommand(s: ConnectSettings): string {
  const lines = shellEnvWords(s).map((w) => `${w} \\`);
  lines.push(cliCommand(`connect ${shellQuote(s.gatewayUrl)}`));
  return lines.join("\n");
}

/**
 * The one command that adds the bridge to Claude Code: `claude mcp add <name>`,
 * one -e per setting, then "--" and the pinned CLI. The name comes first: -e
 * takes several values, and only "--" ends them. Every value is shell-quoted.
 */
export function buildClaudeCodeCommand(s: ConnectSettings): string {
  return [
    `claude mcp add ${shellQuote(sanitizeServerName(s.serverName))} \\`,
    ...shellEnvWords(s).map((w) => `  -e ${w} \\`),
    // -y: Claude Code cannot answer npx's install prompt. CLI_SPEC is an exact version (see CLI_VERSION).
    `  -- npx -y ${shellQuote(CLI_SPEC)} connect ${shellQuote(s.gatewayUrl)}`,
  ].join("\n");
}

export interface McpClientConfig {
  mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
}

/** `mcpServers` entry for Claude Desktop (claude_desktop_config.json) or Claude Code (.mcp.json). */
export function buildMcpConfig(s: ConnectSettings): McpClientConfig {
  return {
    mcpServers: {
      [sanitizeServerName(s.serverName)]: {
        command: "npx",
        // -y: an MCP host cannot answer npx's install prompt. CLI_SPEC is an exact version: the host
        // runs this with the wallet key at every start, so it never floats to a new release.
        args: ["-y", CLI_SPEC, "connect", s.gatewayUrl],
        env: Object.fromEntries(connectEnv(s)),
      },
    },
  };
}

export function sanitizeServerName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned || "cascet";
}

/**
 * What a /connect link may prefill (the setup form on /sell hands its seller,
 * token, highest price and a session limit over this way). A link is untrusted input: the page shows which fields
 * it filled in until the user has looked at them. The network is never taken
 * from a link: the page always starts on testnet, and mainnet takes a click.
 */
export interface ConnectPrefill {
  gatewayUrl: string;
  sellers: string[];
  assets: string[];
  /** Only a valid 0-18 value; otherwise null and the page keeps its default. */
  decimals: string | null;
  perCall: string;
  session: string;
  /** The link asked for mainnet (ignored; the notice says so). */
  requestedMainnet: boolean;
  /** Names of the fields the link filled in, for the "verify before copying" notice. */
  applied: string[];
  /** The same fields as form keys, so the page knows when the user has touched one of them. */
  appliedFields: PrefillField[];
}

export type PrefillField = "gatewayUrl" | "sellers" | "assets" | "decimals" | "perCall" | "session";

const splitEntries = (v: string): string[] => [...new Set(v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

export function readConnectPrefill(params: { get(name: string): string | null } | null): ConnectPrefill {
  const get = (k: string): string => params?.get(k)?.trim() ?? "";
  const gatewayUrl = get("gateway");
  const sellers = splitEntries(get("seller"));
  const assets = splitEntries(get("asset"));
  const decimals = /^\d{1,2}$/.test(get("decimals")) && Number(get("decimals")) <= 18 ? get("decimals") : null;
  const perCall = get("perCall");
  const session = get("session");
  const filled: Array<[PrefillField, string] | false> = [
    Boolean(gatewayUrl) && ["gatewayUrl", "gateway URL"],
    sellers.length > 0 && ["sellers", sellers.length > 1 ? "sellers" : "seller"],
    assets.length > 0 && ["assets", assets.length > 1 ? "tokens" : "token"],
    decimals !== null && ["decimals", "token decimals"],
    Boolean(perCall) && ["perCall", "per-call cap"],
    Boolean(session) && ["session", "session cap"],
  ];
  const applied = filled.filter((x): x is [PrefillField, string] => Boolean(x));
  return {
    gatewayUrl,
    sellers,
    assets,
    decimals,
    perCall,
    session,
    requestedMainnet: get("network") === "mainnet",
    applied: applied.map(([, label]) => label),
    appliedFields: applied.map(([field]) => field),
  };
}

/** What a warning is about, for a page that words it in its own language (lib/i18n/{en,tr}/connect.ts warnings). */
export type ConnectWarningCode =
  | "noSellers"
  | "noSellersOptedOut"
  | "noTokens"
  | "noTokensOptedOut"
  | "noLimit"
  | "noLimitOptedOut"
  | "perCallOverSession"
  | "sessionPerToken"
  | "sessionAnyToken"
  | "mainnet"
  | "localHttp"
  | "jsonKeyPath"
  | "keyPathRelative"
  | "pinPathRelative";

export interface ConnectWarning {
  level: "danger" | "warning" | "info";
  field: "sellers" | "assets" | "budget" | "network" | "gateway" | "key";
  /** The English wording (tests and the docs quote it). */
  message: string;
  code: ConnectWarningCode;
  /** Values the wording needs: noLimit* "missing" ("perCall", "session" or both, comma-joined); sessionPerToken "raw" and "count". */
  params?: Readonly<Record<string, string>>;
  /** Set when only that output is affected; the page shows the warning next to it. */
  output?: "json";
}

export function connectWarnings(s: ConnectSettings, gatewayIsLocal = false): ConnectWarning[] {
  const out: ConnectWarning[] = [];
  if (s.allowedPayTo.length === 0) {
    out.push({
      level: "danger",
      field: "sellers",
      // Worded with the page's labels: "Seller accounts", "Tokens", "Most per call", "Most per session", "Advanced".
      code: s.allowAnySeller ? "noSellersOptedOut" : "noSellers",
      message: s.allowAnySeller
        ? "No seller accounts: with CASCET_ALLOW_ANY_SELLER=1 the bridge pays any seller that a gateway, or anyone in between, names in a payment request."
        : "No seller accounts: cascet connect refuses to start without CASCET_ALLOWED_PAYTO. Add the seller's account hash, or opt out under Advanced.",
    });
  }
  if (s.allowedAssets.length === 0) {
    out.push({
      level: "danger",
      field: "assets",
      code: s.allowAnySeller ? "noTokensOptedOut" : "noTokens",
      message: s.allowAnySeller
        ? "No tokens: a hostile gateway can ask to be paid in a more valuable token that this key holds, and the bridge signs it."
        : "No tokens: cascet connect refuses to start without CASCET_ALLOWED_ASSETS. Add the token's package hash, or opt out under Advanced.",
    });
  }
  if (!s.maxPerCallRaw || !s.maxSessionRaw) {
    const missing = [!s.maxPerCallRaw && "per-call", !s.maxSessionRaw && "session"].filter(Boolean).join(" and ");
    out.push({
      level: "danger",
      field: "budget",
      code: s.allowUnlimitedBudget ? "noLimitOptedOut" : "noLimit",
      params: { missing: [!s.maxPerCallRaw && "perCall", !s.maxSessionRaw && "session"].filter(Boolean).join(",") },
      message: s.allowUnlimitedBudget
        ? `No ${missing} limit: with CASCET_ALLOW_UNLIMITED_BUDGET=1 the bridge keeps paying until the key's balance is gone.`
        : `No ${missing} limit: cascet connect refuses to start without CASCET_MAX_PER_CALL and CASCET_MAX_SESSION. Set both, or opt out under Advanced.`,
    });
  }
  if (s.maxPerCallRaw && s.maxSessionRaw && BigInt(s.maxPerCallRaw) > BigInt(s.maxSessionRaw)) {
    out.push({
      level: "warning",
      field: "budget",
      code: "perCallOverSession",
      message: "Most per call is larger than most per session, so the session limit applies first.",
    });
  }
  // The CLI keeps one session budget per token, and once a token's budget is spent it pays in the next
  // token the gateway offers: the cap bounds the total only when a single token is allowlisted.
  if (s.maxSessionRaw && s.allowedAssets.length > 1) {
    const n = s.allowedAssets.length;
    out.push({
      level: "warning",
      field: "budget",
      code: "sessionPerToken",
      params: { raw: s.maxSessionRaw, count: String(n) },
      message:
        `The session limit applies to each token on its own, as ${s.maxSessionRaw} raw units: with ${n} tokens allowlisted, one running ` +
        "bridge can pay up to that in every one of them in a session, and for a token with fewer decimals it is more whole tokens. " +
        "Allow one token to keep the total within the limit.",
    });
  } else if (s.maxSessionRaw && s.allowedAssets.length === 0 && s.allowAnySeller) {
    out.push({
      level: "warning",
      field: "budget",
      code: "sessionAnyToken",
      message: "The session limit applies to each token on its own, and with no tokens listed the bridge pays in any token: the limit bounds no total.",
    });
  }
  if (s.network === "mainnet") {
    out.push({
      level: "warning",
      field: "network",
      code: "mainnet",
      message: "Mainnet: every paid call spends tokens that have value from this key. Start with small limits and a key that holds only what you are willing to spend.",
    });
  }
  if (gatewayIsLocal) {
    out.push({
      level: "info",
      field: "gateway",
      code: "localHttp",
      message: "Local gateway: plain http is accepted on this machine only. A remote gateway must use https.",
    });
  }
  if (s.keyPath.startsWith("~/")) {
    // The two commands write a leading ~/ as "$HOME/…" (shellPath): only the JSON config cannot use it.
    out.push({ level: "warning", field: "key", code: "jsonKeyPath", message: jsonKeyPathNote(s.keyPath)!, output: "json" });
  } else if (!isAbsolutePath(s.keyPath)) {
    out.push({
      level: "info",
      field: "key",
      code: "keyPathRelative",
      message: "The key file path is relative, so it depends on the folder the bridge starts in. Use the full path, starting with /.",
    });
  }
  if (s.toolPinsPath && !isAbsolutePath(s.toolPinsPath) && !s.toolPinsPath.startsWith("~/")) {
    out.push({
      level: "info",
      field: "key",
      code: "pinPathRelative",
      message:
        "The tool pin file path is relative, so it depends on the folder the MCP host starts the bridge in. Use a full path or ~/…, or leave it empty for the default (~/.cascet/tool-pins.json).",
    });
  }
  return out;
}

/** A full path: "/…", or "C:\…" on Windows. */
export const isAbsolutePath = (p: string): boolean => p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);

/**
 * Why the JSON config cannot use this key path, or null when it can. Cursor,
 * Claude Desktop and other MCP hosts start the bridge in a folder of their own
 * and expand no ~, and @cascet/cli 0.1.1 does not expand ~ in CASCET_KEY_PATH:
 * with anything but a full path, the bridge does not start. /connect then shows
 * this instead of the JSON.
 */
export function jsonKeyPathNote(keyPath: string): string | null {
  if (isAbsolutePath(keyPath)) return null;
  const command = fullPathCommand(keyPath);
  return command
    ? `Cursor, Claude Desktop and other MCP hosts do not expand ~, so the JSON needs the full path. Run ${command} in a terminal and paste what it prints into Key file.`
    : "Cursor, Claude Desktop and other MCP hosts start the bridge in a folder of their own, so the JSON needs the full path to the key file, starting with /. Enter it in Key file.";
}

/** The command that prints the full path of a "~/…" key path, e.g. echo "$HOME/.cascet/agent.pem"; null for any other path. */
export function fullPathCommand(keyPath: string): string | null {
  return keyPath.startsWith("~/") ? `echo ${shellPath(keyPath)}` : null;
}

/**
 * The command that takes the bridge out of Claude Code before its line is
 * added again with new limits: `claude mcp add` refuses a name that exists.
 */
export function buildClaudeCodeRemoveCommand(s: Pick<ConnectSettings, "serverName">): string {
  return `claude mcp remove ${shellQuote(sanitizeServerName(s.serverName))}`;
}

export type AmountResult = { ok: true; raw: string } | { ok: false; error: string };

/** Whole tokens with decimals ("0.25") → raw integer units, exactly (BigInt, no floats). */
export function tokensToRaw(input: string, decimals: number): AmountResult {
  const s = input.trim();
  if (!s) return { ok: false, error: "required" };
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return { ok: false, error: "token decimals must be 0-18" };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, error: "enter a positive number such as 0.5" };
  const [int = "0", frac = ""] = s.split(".");
  if (frac.length > decimals) return { ok: false, error: `this token has ${decimals} decimals; use at most ${decimals} digits after the point` };
  const raw = BigInt(int + frac.padEnd(decimals, "0"));
  if (raw <= 0n) return { ok: false, error: "must be greater than zero" };
  const str = raw.toString();
  if (str.length > 40) return { ok: false, error: "too large" };
  return { ok: true, raw: str };
}

/** Raw integer units → exact decimal token string ("250000000", 9 → "0.25"). */
export function rawToTokens(raw: bigint | string, decimals: number): string {
  const v = typeof raw === "bigint" ? raw : /^\d+$/.test(raw) ? BigInt(raw) : 0n;
  if (decimals <= 0) return v.toString();
  const base = 10n ** BigInt(decimals);
  const frac = (v % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${v / base}.${frac}` : (v / base).toString();
}

// ── Before you start ─────────────────────────────────────────────────────

/** Where the key command writes the agent's key, and the setup's default key file. */
export const DEFAULT_KEY_PATH = "~/.cascet/agent.pem";

/**
 * The Node script of the key command: a new ed25519 key written as a PKCS#8
 * PEM file with mode 0600 and flag "wx" (it never overwrites a file), then
 * Casper's form of its public key, "01" + 32 bytes in hex. It holds no ", $,
 * `, \ or !, so a shell hands it to node unchanged inside double quotes.
 * casper-js-sdk, which the bridge uses, loads the file as an ed25519 key.
 */
export const KEYGEN_SCRIPT =
  "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))";

/**
 * The key command for a new key file in ~/.cascet (made readable only by you):
 * "agent.pem" for the buyer, "fee-payer.pem" for a seller's self-hosted
 * facilitator. `fileName` is a plain file name, so it needs no quoting.
 */
export function keygenCommand(fileName: string): string {
  if (!/^[A-Za-z0-9_-]+\.pem$/.test(fileName)) throw new Error(`not a plain .pem file name: ${fileName}`);
  return `mkdir -p -m 700 ~/.cascet && node -e "${KEYGEN_SCRIPT}" ~/.cascet/${fileName}`;
}

/** Step 1 of "Before you start", the same command as the README's "Try it" block. macOS and Linux; on Windows, WSL. */
export const KEYGEN_COMMAND = keygenCommand(DEFAULT_KEY_PATH.slice("~/.cascet/".length));

/** What the limits do not do, worded as on the homepage. */
export const HONEST_LIMITS = [
  "The bridge on your machine enforces the limits, not a contract.",
  "The session total starts again when the bridge restarts.",
  "The hard ceiling is the balance of the key, so fund it with only what you are willing to spend.",
] as const;

/** Under "Most per session". */
export const SESSION_LINE = "A session lasts while the bridge runs; restarting it starts a new total.";

// ── Names the page can show ──────────────────────────────────────────────

/** A token this site can name. */
export interface KnownToken {
  /** Bare, lower-case 64-hex package hash. */
  hash: string;
  /** Its name on this site (TOKEN_LABELS). */
  label: string;
  symbol: string;
  network: CasperNetwork;
  /** "official": Wrapped CSPR. "cascet-test": CasCet's own test token, which has no value. */
  issuer: "official" | "cascet-test";
}

/**
 * The site's name for a token package (bare or "hash-…"): the official Wrapped
 * CSPR of either network, or a token a listed gateway accepts. Null for any
 * other token, which the page shows by its hash only.
 */
export function knownToken(hash: string): KnownToken | null {
  const h = hash.trim().toLowerCase().replace(/^hash-/, "");
  for (const network of Object.keys(OFFICIAL_WCSPR) as CasperNetwork[]) {
    if (OFFICIAL_WCSPR[network] !== h) continue;
    const label = network === "casper:casper" ? TOKEN_LABELS.wcsprMainnet : TOKEN_LABELS.wcsprTestnet;
    return { hash: h, label, symbol: "WCSPR", network, issuer: "official" };
  }
  for (const g of GATEWAYS) {
    const a = g.assets.find((x) => x.hash === h);
    if (a) return { hash: h, label: a.label, symbol: a.symbol, network: g.network, issuer: a.issuer };
  }
  return null;
}

/** The name of the listed gateway a seller account ("00" + 64 hex) belongs to, or null. */
export function listedSellerName(payTo: string): string | null {
  const p = payTo.trim().toLowerCase();
  return GATEWAYS.find((g) => g.payTo === p)?.name ?? null;
}

// ── Where the form starts: reviewed presets and untrusted links ──────────

/** The per-gateway fields of the /connect form, as its inputs hold them: whole tokens, one entry per line. */
export interface LimitValues {
  gatewayUrl: string;
  network: ConnectNetwork;
  sellers: string;
  assets: string;
  decimals: string;
  perCall: string;
  session: string;
}

/** The "Another gateway" tab before anything is typed: testnet, nobody allowed yet. */
export const EMPTY_LIMITS: Readonly<LimitValues> = {
  gatewayUrl: "",
  network: "testnet",
  sellers: "",
  assets: "",
  decimals: "9",
  perCall: "",
  session: "",
};

/** The label of each preset's gateway tab. */
export const PRESET_TAB_LABELS: Readonly<Record<ConnectPresetId, string>> = { "public-test": "Public test gateway" };

/**
 * The form values of a reviewed preset (lib/gateways.ts): its gateway, seller
 * accounts, token and both limits in whole tokens. Null for a preset that is
 * not on testnet: a preset never selects mainnet.
 */
export function presetLimitValues(preset: ConnectPreset): LimitValues | null {
  if (connectNetworkOf(preset.network) !== "testnet") return null;
  return {
    gatewayUrl: preset.gatewayUrl,
    network: "testnet",
    sellers: preset.allowedPayTo.join("\n"),
    assets: preset.allowedAssets.join("\n"),
    decimals: String(preset.decimals),
    perCall: rawToTokens(preset.maxPerCallRaw, preset.decimals),
    session: rawToTokens(preset.maxSessionRaw, preset.decimals),
  };
}

/** The form values a link filled in: untrusted, so the page warns until the user has checked them. Always testnet. */
export function prefillLimitValues(p: ConnectPrefill): LimitValues {
  return {
    gatewayUrl: p.gatewayUrl,
    network: "testnet",
    sellers: p.sellers.join("\n"),
    assets: p.assets.join("\n"),
    decimals: p.decimals ?? EMPTY_LIMITS.decimals,
    perCall: p.perCall,
    session: p.session,
  };
}

/** The gateway tabs: "listed" is the preset's gateway, "other" any gateway by URL. */
export type GatewayTab = "listed" | "other";

/** How /connect opens for the query of its URL. */
export interface ConnectStart {
  /** The reviewed preset of the first gateway tab. */
  preset: ConnectPreset;
  /** Its values, filled in without the "Prefilled from the link you opened" warning. */
  listed: LimitValues;
  /** The "Another gateway" tab: what a link filled in (untrusted, shown with the warning), or empty. */
  other: LimitValues;
  /** The tab that opens: "other" only when a link filled in fields. */
  tab: GatewayTab;
  prefill: ConnectPrefill;
}

/**
 * Read /connect's query. `?preset=<id>` names a reviewed preset for the first
 * tab, which is also what opens without one: the public test gateway with every
 * limit filled in and no warning. An unknown id is ignored. Every other
 * parameter is untrusted: it fills in the "Another gateway" tab, which then
 * opens first, under the warning. Nothing selects mainnet, network=mainnet
 * included.
 */
export function readConnectStart(params: { get(name: string): string | null } | null): ConnectStart {
  const prefill = readConnectPrefill(params);
  const requested = getConnectPreset(params?.get("preset"));
  const requestedValues = requested ? presetLimitValues(requested) : null;
  const preset = requested && requestedValues ? requested : CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  const listed = requestedValues ?? presetLimitValues(preset) ?? { ...EMPTY_LIMITS };
  const fromLink = prefill.applied.length > 0;
  return {
    preset,
    listed,
    other: fromLink ? prefillLimitValues(prefill) : { ...EMPTY_LIMITS },
    tab: fromLink ? "other" : "listed",
    prefill,
  };
}

// ── Live prices of a listed gateway (read on the server) ─────────────────

/** One token a quoted gateway accepts. */
export interface QuotedToken {
  /** Bare 64-hex package hash, as in the registry. */
  asset: string;
  symbol: string;
  decimals: number;
  /** Tokens per US dollar that the gateway's prices imply, when every listed tool implies the same rate. */
  perUsd: string | null;
  /** The price of every listed tool in this token, raw units; empty unless every listed tool has one. */
  pricesRaw: string[];
}

/** What /connect knows about a listed gateway's live prices: read on the server and passed to the builder. */
export interface GatewayQuote {
  gatewayId: string;
  mcpUrl: string;
  network: CasperNetwork;
  /** When the gateway produced these prices (ISO 8601). */
  asOf: string;
  tokens: QuotedToken[];
}

/**
 * Condense getGatewayPrices() (lib/gateway-prices.ts) for /connect. Null when
 * the prices could not be read or the gateway lists none of its tools now.
 */
export function gatewayQuote(gateway: Gateway, prices: GatewayPrices | null): GatewayQuote | null {
  if (!prices || prices.gatewayId !== gateway.id) return null;
  const tools = prices.tools.filter((t) => t.listed);
  if (tools.length === 0) return null;
  const tokens: QuotedToken[] = [];
  for (const asset of gateway.assets) {
    const found = tools.map((t) => t.prices.find((p) => p.asset === asset.hash));
    const priced = found.filter((p): p is NonNullable<typeof p> => p !== undefined);
    if (priced.length === 0) continue;
    const complete = priced.length === tools.length;
    const rates = new Set(priced.map((p) => p.perUsd));
    tokens.push({
      asset: asset.hash,
      symbol: asset.symbol,
      decimals: asset.decimals,
      perUsd: complete && rates.size === 1 ? (priced[0]!.perUsd ?? null) : null,
      pricesRaw: complete ? priced.map((p) => p.amountRaw) : [],
    });
  }
  return tokens.length > 0 ? { gatewayId: gateway.id, mcpUrl: gateway.mcpUrl, network: gateway.network, asOf: prices.asOf, tokens } : null;
}

/** Fixed-point scale of approxUsd: 10^-18 dollars. */
const USD_SCALE = 18;

/**
 * A raw token amount in US dollars at `perUsd` tokens per dollar, for "≈ $":
 * two significant digits below $1 ("0.0017", "0.10"), cents from $1 up
 * ("1.71"). Exact integer math. Null when it cannot be computed or rounds to
 * nothing.
 */
export function approxUsd(raw: string, decimals: number, perUsd: string): string | null {
  if (!/^\d{1,40}$/.test(raw) || !/^\d{1,12}(\.\d{1,12})?$/.test(perUsd)) return null;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  const [whole = "0", fraction = ""] = perUsd.split(".");
  const rate = BigInt(whole + fraction);
  if (rate === 0n) return null;
  // usd = raw / 10^decimals / (rate / 10^fraction.length), as an integer count of 10^-USD_SCALE dollars.
  const value = (BigInt(raw) * 10n ** BigInt(fraction.length + USD_SCALE)) / (10n ** BigInt(decimals) * rate);
  if (value === 0n) return null;
  // Digits after the point: 2 from $1 up, else two significant ones, never finer than 10^-USD_SCALE.
  const keep = value >= 10n ** BigInt(USD_SCALE) ? 2 : Math.min(USD_SCALE, USD_SCALE - value.toString().length + 2);
  const step = 10n ** BigInt(USD_SCALE - keep);
  const rounded = (value + step / 2n) / step; // half up, in 10^-keep dollars
  const text = rounded.toString().padStart(keep + 1, "0");
  return `${text.slice(0, -keep)}.${text.slice(-keep)}`;
}

/**
 * What the per-call limit does on a quoted gateway, in one line, or null when
 * the prices do not say. A limit below every price refuses the first paid
 * call, which is the point of the public test preset (1 WCSPR against prices
 * of 5.85 to 11.7): the line then names the whole-token limit that covers
 * every price. `capRaw` must use the token's decimals.
 */
/** What the per-call limit does on a quoted gateway, as data (perCallHint words it in English). */
export type PerCallHintData =
  | { kind: "belowAll"; cap: string; enough: string; enoughAmount: string; testnet: boolean }
  | { kind: "allPass"; max: string }
  | { kind: "someAbove"; above: number; total: number; cap: string };

/** perCallHint's facts: amounts as "<tokens> <symbol>" ("1 WCSPR"), `enough` as a whole-token count ("12"). */
export function perCallHintData(capRaw: string, token: QuotedToken, testnet: boolean): PerCallHintData | null {
  if (token.pricesRaw.length === 0 || !/^\d{1,40}$/.test(capRaw)) return null;
  const prices = token.pricesRaw.map((p) => BigInt(p));
  const cap = BigInt(capRaw);
  const above = prices.filter((p) => p > cap).length;
  const max = prices.reduce((a, b) => (b > a ? b : a));
  const unit = 10n ** BigInt(token.decimals);
  const amount = (raw: bigint) => `${rawToTokens(raw, token.decimals)} ${token.symbol}`;
  if (above === prices.length) {
    const enough = (max + unit - 1n) / unit;
    return { kind: "belowAll", cap: amount(cap), enough: enough.toString(), enoughAmount: `${enough} ${token.symbol}`, testnet };
  }
  if (above === 0) return { kind: "allPass", max: amount(max) };
  return { kind: "someAbove", above, total: prices.length, cap: amount(cap) };
}

export function perCallHint(capRaw: string, token: QuotedToken, testnet: boolean): string | null {
  const d = perCallHintData(capRaw, token, testnet);
  if (!d) return null;
  if (d.kind === "belowAll") {
    // The limit lives in the MCP host's config: a new value needs the new setup line, not just this field.
    return (
      `${d.cap} is below every price on this gateway, so your first call is refused. ` +
      `That is the limit working. ${d.testnet ? "Got test tokens? " : ""}Set ${d.enough}, replace your setup with the new line, and ask again.`
    );
  }
  if (d.kind === "allPass") return `Every tool on this gateway costs ${d.max} or less, so this limit lets each call through.`;
  return `${d.above} of the ${d.total} tools on this gateway ${d.above === 1 ? "costs" : "cost"} more than ${d.cap}, so calls to ${d.above === 1 ? "it" : "them"} are refused.`;
}

/** The hints under "Most per call" and "Most per session" for one gateway. */
export interface LimitHints {
  /** "≈ $" of each limit at the seller's rate, as "0.0017"; null without a rate. */
  perCallUsd: string | null;
  sessionUsd: string | null;
  /** The rate and the date it was read, for the line under both limits. */
  rate: string | null;
  /** perCallHint for the one allowed token this gateway prices. */
  perCall: string | null;
  /** Set when that token's decimals differ from the form's; the other hints are null then. */
  decimals: string | null;
  /** Set when this gateway accepts none of the allowed tokens. */
  tokens: string | null;
}

const NO_HINTS: LimitHints = { perCallUsd: null, sessionUsd: null, rate: null, perCall: null, decimals: null, tokens: null };

/**
 * What the limits mean on a quoted gateway. Hints need exactly one allowed
 * token that the gateway prices: with several, the per-token session totals
 * and the gateway's choice of token make one line misleading (the setup's
 * warnings cover that case). "≈ $" is only shown for the official token, at
 * the seller's rate: CasCet's test token has no value.
 */
export function limitHints(
  quote: GatewayQuote | null,
  allowedAssets: readonly string[],
  decimals: number,
  perCallRaw: string | null,
  sessionRaw: string | null,
): LimitHints {
  if (!quote) return NO_HINTS;
  const quoted = quote.tokens.filter((t) => allowedAssets.includes(t.asset));
  if (quoted.length === 0) {
    return allowedAssets.length > 0
      ? { ...NO_HINTS, tokens: "This gateway accepts none of these tokens, so every paid call is refused." }
      : NO_HINTS;
  }
  if (quoted.length > 1) return NO_HINTS;
  const t = quoted[0]!;
  const known = knownToken(t.asset);
  if (t.decimals !== decimals) {
    return {
      ...NO_HINTS,
      decimals: `${known?.label ?? t.symbol} has ${t.decimals} decimals, but the limits are converted with ${decimals}. Set Token decimals under Advanced to ${t.decimals}.`,
    };
  }
  const perUsd = known?.issuer === "official" ? t.perUsd : null;
  const date = formatUtcDate(quote.asOf);
  return {
    perCallUsd: perUsd && perCallRaw ? approxUsd(perCallRaw, t.decimals, perUsd) : null,
    sessionUsd: perUsd && sessionRaw ? approxUsd(sessionRaw, t.decimals, perUsd) : null,
    rate: perUsd ? `Dollar amounts use the seller's rate of ${perUsd} ${t.symbol} per US dollar${date ? `, read ${date}` : ""}.` : null,
    perCall: perCallRaw ? perCallHint(perCallRaw, t, connectNetworkOf(quote.network) === "testnet") : null,
    decimals: null,
    tokens: null,
  };
}

/** "3 paid tools, 5.85 to 11.7 WCSPR a call": the gateway's preferred token with a price for every tool, or null. */
export function priceSummary(quote: GatewayQuote): string | null {
  const t = quote.tokens.find((x) => x.pricesRaw.length > 0);
  if (!t) return null;
  const prices = t.pricesRaw.map((p) => BigInt(p));
  const min = prices.reduce((a, b) => (b < a ? b : a));
  const max = prices.reduce((a, b) => (b > a ? b : a));
  const range = min === max ? rawToTokens(min, t.decimals) : `${rawToTokens(min, t.decimals)} to ${rawToTokens(max, t.decimals)}`;
  return `${prices.length} paid ${prices.length === 1 ? "tool" : "tools"}, ${range} ${t.symbol} a call`;
}
