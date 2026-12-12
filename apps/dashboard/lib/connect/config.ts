/**
 * What `cascet connect` is set up with on the /connect page, and the three ways the page writes it out: a
 * copy-paste shell command, a `claude mcp add` line and an MCP client config (the `mcpServers` shape of Cursor,
 * Claude Desktop and Claude Code). Pure, unit-tested, and safe to import in client components (no @cascet/core:
 * lib/connect/tokens.ts reads it on the server).
 *
 * Env var names follow the CLI (packages/cli): CASCET_KEY_PATH, CASCET_KEY_ALGO,
 * CASCET_NETWORK, CASCET_ALLOWED_PAYTO, CASCET_ALLOWED_ASSETS,
 * CASCET_MAX_PER_CALL, CASCET_MAX_SESSION, CASCET_TOOL_PINS and the explicit
 * opt-outs CASCET_ALLOW_ANY_SELLER / CASCET_ALLOW_UNLIMITED_BUDGET.
 *
 * Beside it: cli.ts (the pinned CLI, shell quoting, the key command), warnings.ts (the safety warnings),
 * amounts.ts (whole tokens and raw units), start.ts (the reviewed presets and what a link may prefill),
 * names.ts (the tokens and sellers the site can name) and quote.ts (a listed gateway's live prices).
 */
import type { KeyConversion, PayeeInput } from "../casper/keys";
import { NETWORK_LABELS, type CasperNetwork } from "../gateways/registry";
import { CLI_SPEC, cliCommand, shellPath, shellQuote } from "./cli";

/**
 * The two networks /connect writes into CASCET_NETWORK. The token hint for each
 * comes from lib/connect/tokens.ts (the official Wrapped CSPR, never CasCet's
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
