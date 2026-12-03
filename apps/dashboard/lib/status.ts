import { isTimeoutError, timeoutSignal } from "./timeout";

/**
 * Live checks of CasCet's public testnet gateway, for /status and /api/status.
 *
 * Four requests, none of which pays for or runs a tool:
 *
 *   discovery  GET  /.well-known/x402.json   the paid tools and their prices are listed
 *   mcp        POST /mcp (initialize)        the MCP endpoint answers
 *   paywall    POST the first paid tool      an unpaid call gets HTTP 402 and payment terms
 *   upstream   GET  /health                  the gateway reaches the tool server behind it
 *
 * A report never carries response text. Details are built from status codes,
 * validated numbers and strictly formatted tokens, so nothing a gateway sends
 * reaches the page as a message.
 */

/** The gateway listed in the MCP Registry (registry/server.json). Testnet only. */
export const STATUS_GATEWAY_URL = "https://cascet.mericcintosun.com";

/** Deadline for each request. */
export const CHECK_TIMEOUT_MS = 6_000;

/** How long a report is reused before the gateway is asked again. */
export const STATUS_TTL_MS = 30_000;

/** Longest body read from the gateway (UTF-16 code units); its discovery document is a few kB. */
const MAX_BODY_LENGTH = 512_000;
/** Longest PAYMENT-REQUIRED header decoded. */
const MAX_HEADER_LENGTH = 65_536;

const USER_AGENT = "cascet-status/1 (+https://cascet.vercel.app/status)";

export const CHECK_IDS = ["discovery", "mcp", "paywall", "upstream"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** "skipped": the check could not run because an earlier one gave it nothing to test. */
export type CheckState = "up" | "down" | "skipped";

export interface CheckResult {
  id: CheckId;
  state: CheckState;
  /** Round-trip time in ms, body included; null when no answer arrived or the check did not run. */
  latencyMs: number | null;
  /** One short sentence about what was seen. Never response text. */
  detail: string;
}

export type OverallState = "operational" | "degraded" | "down";

export interface StatusFacts {
  gatewayVersion: string | null;
  x402Version: number | null;
  paidTools: number | null;
  /** Symbols of the tokens the paid tools accept, e.g. ["WCSPR", "CX402"]. */
  tokens: string[];
  /** CAIP-2 networks the paid tools accept payment on. */
  networks: string[];
  /** Path of the paid tool the paywall check called, e.g. "/tools/get_cspr_market_data". */
  paidToolPath: string | null;
}

export interface StatusReport {
  gateway: string;
  /** ISO time the checks finished. */
  checkedAt: string;
  overall: OverallState;
  checks: CheckResult[];
  facts: StatusFacts;
}

/** What each check is, for people. */
export const CHECK_INFO: Record<CheckId, { label: string; request: string; meaning: string }> = {
  discovery: {
    label: "Paid-tool list",
    request: "GET /.well-known/x402.json",
    meaning: "Agents can find the paid tools and their prices.",
  },
  mcp: {
    label: "MCP endpoint",
    request: "POST /mcp (initialize)",
    meaning: "An MCP host such as Claude or Cursor can connect.",
  },
  paywall: {
    label: "Paywall",
    request: "POST a paid tool, without paying",
    meaning: "An unpaid call is refused with HTTP 402 and the payment terms.",
  },
  upstream: {
    label: "Tool server",
    request: "GET /health",
    meaning: "The gateway reaches the tool server behind it.",
  },
};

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
/** Items of a discovery document that are read; a gateway lists a handful. */
const MAX_ITEMS_READ = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= SAFE_INT_MAX ? value : null;
}

/** JSON, or the first `data:` line of a server-sent-events body (an MCP server may answer either way). */
function parseBody(body: string): unknown {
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

/** All checks pass: operational. No check got a valid answer: down. Anything else: degraded. */
export function summarize(checks: readonly Pick<CheckResult, "state">[]): OverallState {
  if (checks.length > 0 && checks.every((c) => c.state === "up")) return "operational";
  if (checks.every((c) => c.state !== "up")) return "down";
  return "degraded";
}

export interface CheckOptions {
  fetch?: typeof fetch;
  /** Monotonic clock in ms, for latencies. */
  now?: () => number;
  /** Wall clock, for `checkedAt`. */
  date?: () => Date;
  timeoutMs?: number;
}

const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "cascet-status", version: "1" } },
};

async function probe(
  fetchFn: typeof fetch,
  url: string,
  init: { method: "GET" | "POST"; accept: string; body?: unknown },
  timeoutMs: number,
  now: () => number,
): Promise<Probe> {
  const started = now();
  try {
    const res = await fetchFn(url, {
      method: init.method,
      headers: {
        accept: init.accept,
        "user-agent": USER_AGENT,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      // A redirect is an answer to judge (not HTTP 200), never a place to follow.
      redirect: "manual",
      cache: "no-store",
      signal: timeoutSignal(timeoutMs),
    });
    const body = await res.text();
    const latencyMs = Math.max(0, Math.round(now() - started));
    if (body.length > MAX_BODY_LENGTH) return { ok: false, reason: "too-large", latencyMs };
    return { ok: true, status: res.status, header: (name) => res.headers.get(name), body, latencyMs };
  } catch (e) {
    return { ok: false, reason: isTimeoutError(e) ? "timeout" : "network", latencyMs: null };
  }
}

/** Run the four checks against `gateway`. Never rejects: a failed request is a failed check. */
export async function checkGateway(gateway: string = STATUS_GATEWAY_URL, o: CheckOptions = {}): Promise<StatusReport> {
  const fetchFn = o.fetch ?? fetch;
  const now = o.now ?? (() => performance.now());
  const timeoutMs = o.timeoutMs ?? CHECK_TIMEOUT_MS;
  const origin = new URL(gateway).origin;
  const get = (path: string) => probe(fetchFn, origin + path, { method: "GET", accept: "application/json" }, timeoutMs, now);
  const post = (path: string, body: unknown, accept = "application/json") =>
    probe(fetchFn, origin + path, { method: "POST", accept, body }, timeoutMs, now);

  const [discoveryProbe, mcpProbe, upstreamProbe] = await Promise.all([
    get("/.well-known/x402.json"),
    post("/mcp", INITIALIZE, "application/json, text/event-stream"),
    get("/health"),
  ]);
  const discovery = readDiscovery(discoveryProbe, origin);
  const mcp = readMcp(mcpProbe);
  const upstream = readUpstream(upstreamProbe);
  // The paywall is tested on a tool the gateway itself lists, so it has to wait for the list.
  const paywallProbe = discovery.paidToolPath === null ? null : await post(discovery.paidToolPath, {});

  const checks: CheckResult[] = [
    { id: "discovery", state: discovery.state, latencyMs: discoveryProbe.latencyMs, detail: discovery.detail },
    { id: "mcp", state: mcp.state, latencyMs: mcpProbe.latencyMs, detail: mcp.detail },
    paywallProbe === null
      ? { id: "paywall", state: "skipped", latencyMs: null, detail: "not checked: no paid tool of this gateway is listed" }
      : { id: "paywall", ...readPaywall(paywallProbe), latencyMs: paywallProbe.latencyMs },
    { id: "upstream", state: upstream.state, latencyMs: upstreamProbe.latencyMs, detail: upstream.detail },
  ];

  return {
    gateway: origin,
    checkedAt: (o.date?.() ?? new Date()).toISOString(),
    overall: summarize(checks),
    checks,
    facts: {
      gatewayVersion: mcp.gatewayVersion,
      x402Version: discovery.x402Version,
      paidTools: discovery.paidTools,
      tokens: discovery.tokens,
      networks: discovery.networks,
      paidToolPath: discovery.paidToolPath,
    },
  };
}

/**
 * Reuse one report for `ttlMs` and share one run between callers that arrive
 * while it is in flight, so page views cannot multiply requests to the gateway.
 * In memory: each server instance keeps its own.
 */
export function createStatusCache(
  run: () => Promise<StatusReport>,
  ttlMs: number = STATUS_TTL_MS,
  now: () => number = Date.now,
): () => Promise<StatusReport> {
  let cached: { at: number; report: StatusReport } | undefined;
  let inflight: Promise<StatusReport> | undefined;
  return () => {
    if (cached && now() - cached.at < ttlMs) return Promise.resolve(cached.report);
    inflight ??= run()
      .then((report) => {
        cached = { at: now(), report };
        return report;
      })
      .finally(() => {
        inflight = undefined;
      });
    return inflight;
  };
}

/** The current report on the public gateway, at most {@link STATUS_TTL_MS} old. */
export const getStatus = createStatusCache(() => checkGateway());
