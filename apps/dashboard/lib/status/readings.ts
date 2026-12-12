/**
 * What a gateway's answers say, for the live checks (lib/status/check.ts): its discovery document, MCP initialize,
 * an unpaid call to a paid tool and its health. Pure: an answer goes in and a verdict comes out, built from status
 * codes, validated numbers and strictly formatted tokens, never from response text.
 */

/** What one request produced: an answer, or why there was none. */
export type Probe =
  | { ok: true; status: number; header: (name: string) => string | null; body: string; latencyMs: number }
  | { ok: false; reason: "timeout" | "network" | "too-large"; latencyMs: number | null };

type Verdict = { state: "up" | "down"; detail: string };

const SAFE_INT_MAX = 1_000_000;
const TOKEN_SYMBOL = /^[A-Za-z0-9]{1,12}$/;
const CASPER_NETWORK = /^casper:[-_a-zA-Z0-9]{1,32}$/;
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/;
const PROTOCOL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOOL_PATH = /^\/tools\/[A-Za-z0-9_.-]{1,128}$/;
const MAX_TOKENS = 6;
const MAX_NETWORKS = 4;
/** Items of a list that are read (a discovery document, a facilitator's kinds or signers); each holds a handful. */
export const MAX_ITEMS_READ = 500;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= SAFE_INT_MAX ? value : null;
}

/** JSON, or the first `data:` line of a server-sent-events body (an MCP server may answer either way). */
export function parseBody(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    const line = body.split(/\r?\n/).find((l) => l.startsWith("data:"));
    if (line === undefined) return undefined;
    try {
      return JSON.parse(line.slice(5));
    } catch {
      return undefined;
    }
  }
}

function noAnswer(probe: Extract<Probe, { ok: false }>): Verdict {
  const detail =
    probe.reason === "timeout"
      ? "did not answer in time"
      : probe.reason === "too-large"
        ? "the answer was too large to read"
        : "could not connect";
  return { state: "down", detail };
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export interface DiscoveryReading extends Verdict {
  x402Version: number | null;
  paidTools: number | null;
  tokens: string[];
  networks: string[];
  /** A paid tool's route on this gateway, to test the paywall with. */
  paidToolPath: string | null;
}

/**
 * Read the discovery document. `origin` is the gateway's own origin: a tool
 * route on any other host is ignored, so the paywall check only ever calls the
 * gateway it was pointed at.
 */
export function readDiscovery(probe: Probe, origin: string): DiscoveryReading {
  const none = { x402Version: null, paidTools: null, tokens: [], networks: [], paidToolPath: null };
  if (!probe.ok) return { ...noAnswer(probe), ...none };
  if (probe.status !== 200) return { state: "down", detail: `answered HTTP ${probe.status}`, ...none };
  const doc = parseBody(probe.body);
  if (!isRecord(doc)) return { state: "down", detail: "the answer was not valid JSON", ...none };
  const x402Version = count(doc.x402Version);
  const items = Array.isArray(doc.items) ? doc.items : null;
  if (x402Version === null || items === null) {
    return { state: "down", detail: "the answer is not an x402 discovery document", ...none };
  }

  const tokens: string[] = [];
  const networks: string[] = [];
  let paidToolPath: string | null = null;
  for (const item of items.slice(0, MAX_ITEMS_READ)) {
    if (!isRecord(item)) continue;
    if (paidToolPath === null && typeof item.resource === "string") paidToolPath = toolPathOn(origin, item.resource);
    for (const option of Array.isArray(item.accepts) ? item.accepts : []) {
      if (!isRecord(option)) continue;
      const symbol = isRecord(option.extra) ? option.extra.symbol : undefined;
      if (typeof symbol === "string" && TOKEN_SYMBOL.test(symbol) && !tokens.includes(symbol) && tokens.length < MAX_TOKENS) {
        tokens.push(symbol);
      }
      const network = option.network;
      if (typeof network === "string" && CASPER_NETWORK.test(network) && !networks.includes(network) && networks.length < MAX_NETWORKS) {
        networks.push(network);
      }
    }
  }

  const found = { x402Version, paidTools: items.length, tokens, networks, paidToolPath };
  if (items.length === 0) return { state: "down", detail: "lists no paid tools", ...found };
  return { state: "up", detail: `x402 version ${x402Version}, ${plural(items.length, "paid tool")} listed`, ...found };
}

/** The path of `resource` when it is a tool route on `origin`; null for anything else. */
function toolPathOn(origin: string, resource: string): string | null {
  try {
    const url = new URL(resource);
    return url.origin === origin && TOOL_PATH.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}

export interface McpReading extends Verdict {
  gatewayVersion: string | null;
}

export function readMcp(probe: Probe): McpReading {
  if (!probe.ok) return { ...noAnswer(probe), gatewayVersion: null };
  if (probe.status !== 200) return { state: "down", detail: `answered HTTP ${probe.status}`, gatewayVersion: null };
  const reply = parseBody(probe.body);
  const result = isRecord(reply) && isRecord(reply.result) ? reply.result : undefined;
  const serverInfo = result && isRecord(result.serverInfo) ? result.serverInfo : undefined;
  if (!serverInfo || typeof serverInfo.name !== "string") {
    return { state: "down", detail: "did not answer MCP initialize", gatewayVersion: null };
  }
  const version = typeof serverInfo.version === "string" && VERSION.test(serverInfo.version) ? serverInfo.version : null;
  const protocol =
    typeof result?.protocolVersion === "string" && PROTOCOL_DATE.test(result.protocolVersion) ? result.protocolVersion : null;
  return {
    state: "up",
    detail: protocol ? `answers MCP initialize (protocol ${protocol})` : "answers MCP initialize",
    gatewayVersion: version,
  };
}

/** Longest PAYMENT-REQUIRED header decoded. */
const MAX_HEADER_LENGTH = 65_536;

export function readPaywall(probe: Probe): Verdict {
  if (!probe.ok) return noAnswer(probe);
  if (probe.status >= 200 && probe.status < 300) {
    return { state: "down", detail: "the tool answered without asking for payment" };
  }
  if (probe.status !== 402) return { state: "down", detail: `answered HTTP ${probe.status}` };
  const header = probe.header("payment-required");
  const terms = header && header.length <= MAX_HEADER_LENGTH ? decodeBase64Json(header) : undefined;
  if (!isRecord(terms) || !Array.isArray(terms.accepts) || terms.accepts.length === 0) {
    return { state: "down", detail: "answered HTTP 402 without readable payment terms" };
  }
  return { state: "up", detail: `refuses an unpaid call with HTTP 402 and ${plural(terms.accepts.length, "payment option")}` };
}

function decodeBase64Json(value: string): unknown {
  try {
    return JSON.parse(Buffer.from(value, "base64").toString("utf8"));
  } catch {
    return undefined;
  }
}

export function readUpstream(probe: Probe): Verdict {
  if (!probe.ok) return noAnswer(probe);
  if (probe.status !== 200) return { state: "down", detail: `answered HTTP ${probe.status}` };
  const health = parseBody(probe.body);
  if (!isRecord(health) || health.status !== "ok") return { state: "down", detail: "the gateway does not report itself healthy" };
  const upstream = isRecord(health.upstream) ? health.upstream : undefined;
  if (upstream?.state !== "connected") {
    return { state: "down", detail: "the gateway is running but its tool server is not connected" };
  }
  const priced = isRecord(upstream.tools) ? count(upstream.tools.priced) : null;
  return { state: "up", detail: priced === null ? "tool server connected" : `tool server connected, ${plural(priced, "paid tool")}` };
}
