import net from "node:net";
import { envReferences, normalizePayTo } from "@cascet/core";
import { TESTNET, type CloudConfig, type FeatureFlags } from "../config.js";
import { CloudHttpError } from "../context.js";
import { usdToNano } from "../money.js";

/**
 * Create-time checks for hosted gateways (design §7.2), stricter than
 * cascetConfigSchema. The seller sets only: name, upstream URL, header
 * templates, secrets, payTo, tool prices and free tools.
 */

export const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
export const RESERVED_SLUGS = new Set(["pay", "v1", "g", "admin", "health"]);
export const TOOL_NAME = /^[A-Za-z0-9_.-]{1,128}$/;
export const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;
export const TOOL_PRICE = /^\$\d+(\.\d{1,9})?$/;
export const MAX_TOOLS = 64;
export const MAX_HEADERS = 8;
export const MAX_HEADER_TEMPLATE = 512;
export const MAX_NAME = 80;
/** Headers that frame the request or carry the MCP session: never set by a seller. */
export const PLATFORM_HEADERS = new Set([
  "host",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
  "upgrade",
  "te",
  "trailer",
  "proxy-authorization",
  "cookie",
  "mcp-session-id",
  "mcp-protocol-version",
]);

const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".localdomain", ".home.arpa", ".lan"];

const bad = (message: string, code = "invalid"): CloudHttpError => new CloudHttpError(400, code, message);

/** Hosted gateways exist on the testnet only in this version, and only when enabled. */
export function assertHostedAvailable(cfg: Pick<CloudConfig, "network" | "hosted">): void {
  if (cfg.network !== TESTNET) throw new CloudHttpError(403, "mainnet_refused", "hosted gateways are testnet only in this version");
  if (!cfg.hosted.enabled) throw new CloudHttpError(403, "hosted_disabled", "hosted gateways are not enabled on this server");
}

export function checkSlug(value: unknown): string {
  if (typeof value !== "string" || !SLUG.test(value)) {
    throw bad("slug must be 3-40 characters: lower-case letters, digits and hyphens, starting with a letter or digit");
  }
  if (RESERVED_SLUGS.has(value)) throw bad(`slug "${value}" is reserved`);
  return value;
}

export function checkName(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "" || value.length > MAX_NAME || /[\u0000-\u001f\u007f]/.test(value)) {
    throw bad(`name must be 1-${MAX_NAME} printable characters`);
  }
  return value.trim();
}

/** The upstream URL, normalized; https to a public DNS name only (dev: http://127.0.0.1:<port>). */
export function checkUpstreamUrl(
  value: unknown,
  cfg: Pick<CloudConfig, "hosted">,
  flags: Pick<FeatureFlags, "devLoopback">,
): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) throw bad("upstreamUrl must be a URL of at most 2048 characters");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw bad("upstreamUrl is not a URL");
  }
  if (url.username || url.password) throw bad("upstreamUrl must not carry a user name or password");
  if (url.hash) throw bad("upstreamUrl must not have a fragment");
  if (flags.devLoopback && url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port !== "") return url.href;
  if (url.protocol !== "https:") throw bad("upstreamUrl must be https://");
  if (url.port !== "" && url.port !== "443") throw bad("upstreamUrl must use port 443");
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  if (net.isIP(host.replace(/^\[|\]$/g, ""))) throw bad("upstreamUrl must name a host, not an IP address");
  const labels = host.split(".");
  if (labels.length < 2 || host.length > 253 || !labels.every(l => DNS_LABEL.test(l)) || !/[a-z]/.test(labels[labels.length - 1]!)) {
    throw bad("upstreamUrl must name a public DNS host");
  }
  if (host === "localhost" || BLOCKED_SUFFIXES.some(s => host.endsWith(s))) throw bad("upstreamUrl must name a public host");
  for (const own of cfg.hosted.ownHostnames) {
    const o = own.toLowerCase().replace(/\.$/, "");
    if (host === o || host.endsWith(`.${o}`)) throw bad("upstreamUrl cannot point at this service");
  }
  url.hostname = host;
  return url.href;
}

/** An account hash payee, never the revenue account. Ownership and uniqueness are checked by the caller. */
export function checkPayTo(value: unknown, cfg: Pick<CloudConfig, "revenue">): string {
  if (typeof value !== "string") throw bad("payTo must be an account hash (\"00\" + 64 hex)");
  let payTo: string;
  try {
    payTo = normalizePayTo(value);
  } catch (err) {
    throw bad(err instanceof Error ? err.message : String(err));
  }
  if (!/^00[0-9a-f]{64}$/.test(payTo)) throw bad("payTo must be an account hash (\"00\" + 64 hex); contract packages cannot be paid today");
  if (payTo === cfg.revenue.payTo) throw new CloudHttpError(409, "payto_taken", "payTo cannot be CasCet's revenue account");
  return payTo;
}

export interface ToolTableInput {
  tools: Record<string, { price: string; settleBeforeExecute?: boolean }>;
  freeTools: string[];
}

/** The seller's price table: only price and settleBeforeExecute per tool, never a default price or assets. */
export function checkTools(body: unknown): ToolTableInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw bad("expected {tools, freeTools}");
  for (const key of Object.keys(body)) if (key !== "tools" && key !== "freeTools") throw bad(`"${key.slice(0, 40)}" cannot be set`);
  const { tools: rawTools = {}, freeTools: rawFree = [] } = body as { tools?: unknown; freeTools?: unknown };
  if (typeof rawTools !== "object" || rawTools === null || Array.isArray(rawTools)) throw bad("tools must be an object");
  if (!Array.isArray(rawFree)) throw bad("freeTools must be a list");
  const entries = Object.entries(rawTools as Record<string, unknown>);
  if (entries.length + rawFree.length > MAX_TOOLS) throw bad(`at most ${MAX_TOOLS} tools`);
  const tools: ToolTableInput["tools"] = {};
  for (const [name, entry] of entries) {
    if (!TOOL_NAME.test(name)) throw bad(`tool name "${name.slice(0, 40)}" is not allowed`);
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) throw bad(`tools.${name} must be {price}`);
    for (const key of Object.keys(entry)) {
      if (key !== "price" && key !== "settleBeforeExecute") throw bad(`tools.${name}.${key.slice(0, 40)} cannot be set`);
    }
    const { price, settleBeforeExecute } = entry as { price?: unknown; settleBeforeExecute?: unknown };
    if (typeof price !== "string" || !TOOL_PRICE.test(price) || usdToNano(price) <= 0n) {
      throw bad(`tools.${name}.price must be a USD amount above zero like "$0.01" (at most 9 decimals)`);
    }
    if (settleBeforeExecute !== undefined && typeof settleBeforeExecute !== "boolean") throw bad(`tools.${name}.settleBeforeExecute must be true or false`);
    tools[name] = settleBeforeExecute === undefined ? { price } : { price, settleBeforeExecute };
  }
  const freeTools: string[] = [];
  for (const name of rawFree) {
    if (typeof name !== "string" || !TOOL_NAME.test(name)) throw bad("freeTools holds tool names");
    if (Object.hasOwn(tools, name)) throw bad(`"${name}" cannot be both paid and free`);
    if (!freeTools.includes(name)) freeTools.push(name);
  }
  return { tools, freeTools };
}

/** Header templates: literal text plus ${NAME} references to secrets of this gateway, nothing else. */
export function checkHeaders(body: unknown, secretNames: readonly string[]): Record<string, string> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw bad("expected {\"Header-Name\": \"template\"}");
  const entries = Object.entries(body as Record<string, unknown>);
  if (entries.length > MAX_HEADERS) throw bad(`at most ${MAX_HEADERS} headers`);
  const out: Record<string, string> = {};
  for (const [name, template] of entries) {
    if (!HEADER_NAME.test(name)) throw bad(`"${name.slice(0, 40)}" is not a header name`);
    if (PLATFORM_HEADERS.has(name.toLowerCase())) throw bad(`header ${name} is set by the platform`);
    if (typeof template !== "string" || template.length === 0 || template.length > MAX_HEADER_TEMPLATE) {
      throw bad(`header ${name}: the template must be 1-${MAX_HEADER_TEMPLATE} characters`);
    }
    if (/[\u0000-\u001f\u007f]/.test(template)) throw bad(`header ${name}: no control characters`);
    const withoutRefs = template.replace(/\$\{[A-Z][A-Z0-9_]{0,63}\}/g, "");
    if (withoutRefs.includes("$")) throw bad(`header ${name}: "$" may only start a \${SECRET} reference`);
    for (const ref of envReferences(template)) {
      if (!secretNames.includes(ref)) throw bad(`header ${name} uses \${${ref}}, which is not a secret of this gateway (set it first)`);
    }
    out[name] = template;
  }
  return out;
}
