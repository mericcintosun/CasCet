import { NODE_URL } from "./casper/constants";
import { NETWORK_LABELS, PUBLIC_TEST_GATEWAY, type CasperNetwork, type GatewayFeePayer } from "./gateways";
import { SITE_URL } from "./site";
import { isTimeoutError, timeoutSignal } from "./timeout";

/**
 * Live checks of CasCet's public testnet gateway, for /tools and /api/status.
 *
 * Five checks, none of which pays for, runs or signs anything:
 *
 *   discovery  GET  /.well-known/x402.json   the paid tools and their prices are listed
 *   mcp        POST /mcp (initialize)        the MCP endpoint answers
 *   paywall    POST the first paid tool      an unpaid call gets HTTP 402 and payment terms
 *   upstream   GET  /health                  the gateway reaches the tool server behind it
 *   feePayer   query_balance on a Casper testnet node:
 *                                            the account that pays the network fee of each
 *                                            settle of the gateway's payments holds enough CSPR
 *
 * A report never carries response text. Details are built from status codes,
 * validated numbers and strictly formatted tokens, so nothing a gateway, the
 * facilitator or the node sends reaches the page as a message.
 */

/** The gateway listed in the MCP Registry (registry/server.json): the origin of the registry's public test gateway. Testnet only. */
export const STATUS_GATEWAY_URL = new URL(PUBLIC_TEST_GATEWAY.mcpUrl).origin;

/** The network the status gateway is paid on: its fee payer is looked up for this network. */
export const STATUS_NETWORK: CasperNetwork = PUBLIC_TEST_GATEWAY.network;

/**
 * Who pays the network fee of each settle of the status gateway's payments,
 * from the registry: the fee payer of CasCet's self-hosted facilitator, which
 * settles both of its tokens. The hosted CSPR.cloud facilitator does not settle
 * this gateway's payments, so its fee payer is not checked.
 */
export const STATUS_FEE_PAYER: GatewayFeePayer = PUBLIC_TEST_GATEWAY.feePayer;

/** The Casper testnet node the fee payer's balance is read from: the one the rest of the site reads testnet from. */
export const STATUS_NODE_URL = NODE_URL;

/** A fee payer holding at least this much passes: 10 CSPR, in motes. */
export const FEE_PAYER_UP_MOTES = 10_000_000_000n;
/** Below this the fee-payer check fails: 3 CSPR, in motes. In between it is "degraded". */
export const FEE_PAYER_DOWN_MOTES = 3_000_000_000n;

/** Deadline for each request. */
export const CHECK_TIMEOUT_MS = 6_000;

/** How long a report is reused before the gateway is asked again. */
export const STATUS_TTL_MS = 30_000;

/** Longest body read from the gateway (UTF-16 code units); its discovery document is a few kB. */
const MAX_BODY_LENGTH = 512_000;
/** Longest PAYMENT-REQUIRED header decoded. */
const MAX_HEADER_LENGTH = 65_536;

const USER_AGENT = `cascet-status/1 (+${SITE_URL}/tools)`;

export const CHECK_IDS = ["discovery", "mcp", "paywall", "upstream", "feePayer"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/**
 * "up" passes and "down" fails. "degraded" (the fee payer only) passes for now
 * but is running low. "skipped": the check could not run, because an earlier
 * one gave it nothing to test (paywall) or because the fee payer or its
 * balance could not be read (feePayer; this one does not change `overall`).
 */
export type CheckState = "up" | "degraded" | "down" | "skipped";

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
  feePayer: {
    label: "Fee payer",
    request:
      STATUS_FEE_PAYER.kind === "account"
        ? "query_balance on a Casper node"
        : "GET /supported on the facilitator, then query_balance on a Casper node",
    meaning:
      `Payments can settle: the account that pays their network fees holds at least ${formatCspr(FEE_PAYER_UP_MOTES)} CSPR. ` +
      `It belongs to ${STATUS_FEE_PAYER.facilitator}, which settles this gateway's payments. ` +
      `Under ${formatCspr(FEE_PAYER_DOWN_MOTES)} CSPR fails.`,
  },
};

/** What one request produced: an answer, or why there was none. */
export type Probe =
  | { ok: true; status: number; header: (name: string) => string | null; body: string; latencyMs: number }
  | { ok: false; reason: "timeout" | "network" | "too-large"; latencyMs: number | null };

type Verdict = { state: "up" | "down"; detail: string };

/**
 * Motes → whole CSPR, rounded down to 2 decimals, with thousands separators:
 * 9976860000000n → "9,976.86", 2145235542n → "2.14", 10000000000n → "10".
 * Rounded down so a balance just under a threshold never reads as the threshold.
 */
export function formatCspr(motes: bigint): string {
  const cents = (motes < 0n ? 0n : motes) / 10_000_000n;
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (cents % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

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

// ── Fee payer ────────────────────────────────────────────────────────────

const ACCOUNT_HASH = /^[0-9a-f]{64}$/;
/** A CSPR balance in motes: an integer string (the total supply has 20 digits). */
const MOTES = /^\d{1,30}$/;
/** Fee payer accounts whose balance is read at most: a facilitator names one or two per network. */
const MAX_FEE_PAYERS = 4;

export interface FeePayerList {
  /** Account hashes (bare, lowercase hex), in the facilitator's order, at most 4. */
  accounts: string[];
  /**
   * True when every account pays fees on the network (kinds[].extra.feePayer,
   * signers[network]): then the lowest balance decides. False for a list across
   * all Casper networks (signers["casper:*"]): then the account that holds the
   * most CSPR on the network is taken as its fee payer.
   */
  networkSpecific: boolean;
}

function accountHashOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().toLowerCase().replace(/^account-hash-/, "");
  return ACCOUNT_HASH.test(hex) ? hex : null;
}

/**
 * The accounts that may pay the network fee of a settle on `network`, from a
 * facilitator's GET /supported answer, most specific source first:
 * kinds[].extra.feePayer of the "exact" kind for `network` (the hosted
 * facilitator's earlier format), then signers[network], then
 * signers["casper:*"] (its format in December 2026, one list for mainnet and
 * testnet). Only strictly formatted account hashes are kept.
 */
export function readFeePayerList(supported: unknown, network: CasperNetwork = STATUS_NETWORK): FeePayerList {
  if (!isRecord(supported)) return { accounts: [], networkSpecific: true };
  const kinds = Array.isArray(supported.kinds) ? supported.kinds.slice(0, MAX_ITEMS_READ) : [];
  for (const kind of kinds) {
    if (!isRecord(kind) || kind.scheme !== "exact" || kind.network !== network || !isRecord(kind.extra)) continue;
    const account = accountHashOf(kind.extra.feePayer);
    if (account !== null) return { accounts: [account], networkSpecific: true };
  }
  const signers = isRecord(supported.signers) ? supported.signers : {};
  const wildcard = `${network.split(":")[0]}:*`;
  for (const key of [network, wildcard]) {
    const list = Object.hasOwn(signers, key) ? signers[key] : undefined;
    if (!Array.isArray(list)) continue;
    const accounts: string[] = [];
    for (const entry of list.slice(0, MAX_ITEMS_READ)) {
      const account = accountHashOf(entry);
      if (account !== null && !accounts.includes(account)) accounts.push(account);
      if (accounts.length === MAX_FEE_PAYERS) break;
    }
    if (accounts.length > 0) return { accounts, networkSpecific: key === network };
  }
  return { accounts: [], networkSpecific: true };
}

export interface SupportedReading extends FeePayerList {
  /** Why the fee payer is not checked ("not checked: …"), or null when there are accounts to read. */
  detail: string | null;
}

/** Read the facilitator's GET /supported: the fee payer accounts to check, or why there are none. */
export function readSupported(probe: Probe, network: CasperNetwork = STATUS_NETWORK): SupportedReading {
  const none = (why: string): SupportedReading => ({ accounts: [], networkSpecific: true, detail: `not checked: ${why}` });
  if (!probe.ok) {
    if (probe.reason === "timeout") return none("the facilitator did not answer in time");
    if (probe.reason === "too-large") return none("the facilitator's answer was too large to read");
    return none("could not connect to the facilitator");
  }
  if (probe.status !== 200) return none(`the facilitator answered HTTP ${probe.status}`);
  const doc = parseBody(probe.body);
  if (!isRecord(doc)) return none("the facilitator's answer was not valid JSON");
  const list = readFeePayerList(doc, network);
  if (list.accounts.length === 0) return none(`the facilitator names no fee payer for ${NETWORK_LABELS[network]}`);
  return { ...list, detail: null };
}

/** The balance in motes of a query_balance answer; null for an error (no such purse), a failed request or anything malformed. */
export function readBalance(probe: Probe): bigint | null {
  if (!probe.ok || probe.status !== 200) return null;
  const reply = parseBody(probe.body);
  const result = isRecord(reply) && isRecord(reply.result) ? reply.result : undefined;
  return typeof result?.balance === "string" && MOTES.test(result.balance) ? BigInt(result.balance) : null;
}

export interface FeePayerBalance {
  /** The account as the check knows it: a bare account hash or a public key, hex. */
  account: string;
  motes: bigint;
}

export type FeePayerVerdict = { state: "up" | "degraded" | "down" | "skipped"; detail: string };

/**
 * Judge the fee payer from the balances that could be read: at least
 * {@link FEE_PAYER_UP_MOTES} passes, under {@link FEE_PAYER_DOWN_MOTES} fails,
 * and in between it is "degraded". See {@link FeePayerList.networkSpecific} for
 * which balance counts when there are several.
 */
export function judgeFeePayer(balances: readonly FeePayerBalance[], networkSpecific: boolean): FeePayerVerdict {
  if (balances.length === 0) return { state: "skipped", detail: "not checked: the fee payer's balance could not be read" };
  const pick = balances.reduce((a, b) => ((networkSpecific ? b.motes < a.motes : b.motes > a.motes) ? b : a));
  const lowest = networkSpecific && balances.length > 1 ? `, the lowest of ${balances.length}` : "";
  const holds = `fee payer ${pick.account.slice(0, 8)}… holds ${formatCspr(pick.motes)} CSPR${lowest}`;
  if (pick.motes >= FEE_PAYER_UP_MOTES) return { state: "up", detail: holds };
  if (pick.motes >= FEE_PAYER_DOWN_MOTES) return { state: "degraded", detail: `${holds}, which is running low` };
  return { state: "down", detail: `${holds}, too little to keep settling payments` };
}

/** All checks pass: operational. No check got a valid answer: down. Anything else: degraded. */
export function summarize(checks: readonly Pick<CheckResult, "state">[]): OverallState {
  if (checks.length > 0 && checks.every((c) => c.state === "up")) return "operational";
  if (checks.every((c) => c.state !== "up" && c.state !== "degraded")) return "down";
  return "degraded";
}

/**
 * The overall state of a report. The gateway's own four checks decide it, as
 * {@link summarize} does; the fee payer can only lower "operational" to
 * "degraded", because a gateway whose payments cannot settle is not fully
 * operational. A fee payer that could not be read ("skipped") changes nothing,
 * and a funded one never lifts a gateway that does not answer. So "operational",
 * "degraded" and "down" keep their meaning for the README badge, which reads it.
 */
export function overallOf(checks: readonly Pick<CheckResult, "id" | "state">[]): OverallState {
  const overall = summarize(checks.filter((c) => c.id !== "feePayer"));
  const feePayer = checks.find((c) => c.id === "feePayer")?.state;
  return overall === "operational" && (feePayer === "down" || feePayer === "degraded") ? "degraded" : overall;
}

export interface CheckOptions {
  fetch?: typeof fetch;
  /** Monotonic clock in ms, for latencies. */
  now?: () => number;
  /** Wall clock, for `checkedAt`. */
  date?: () => Date;
  timeoutMs?: number;
  /** Whose balance the fee-payer check reads. Default {@link STATUS_FEE_PAYER}. */
  feePayer?: GatewayFeePayer;
  /** Casper node JSON-RPC endpoint the fee payer's balance is read from. Default {@link STATUS_NODE_URL}. */
  nodeUrl?: string;
  /** The network whose fee payer is checked. Default {@link STATUS_NETWORK}. */
  network?: CasperNetwork;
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

/** The main purse of an account, as query_balance names it. */
type PurseIdentifier = { main_purse_under_public_key: string } | { main_purse_under_account_hash: string };

/** The read-only JSON-RPC request for the CSPR balance of an account's main purse. */
function queryBalance(purse: PurseIdentifier) {
  return { jsonrpc: "2.0", id: 1, method: "query_balance", params: { purse_identifier: purse } };
}

/**
 * The fee-payer check: the balance of the fee payer, read from the node. For a
 * hosted facilitator, its GET /supported first names the accounts to read.
 * Every request only reads. Never rejects. Its latency covers every step; a
 * skipped check has none.
 */
async function checkFeePayer(
  fetchFn: typeof fetch,
  o: { feePayer: GatewayFeePayer; nodeUrl: string; network: CasperNetwork; timeoutMs: number; now: () => number },
): Promise<CheckResult> {
  const started = o.now();
  let accounts: { account: string; purse: PurseIdentifier }[];
  let networkSpecific = true;
  if (o.feePayer.kind === "account") {
    const { publicKey } = o.feePayer;
    accounts = [{ account: publicKey, purse: { main_purse_under_public_key: publicKey } }];
  } else {
    const supportedUrl = `${o.feePayer.url.replace(/\/+$/, "")}/supported`;
    const supported = readSupported(await probe(fetchFn, supportedUrl, { method: "GET", accept: "application/json" }, o.timeoutMs, o.now), o.network);
    if (supported.detail !== null) return { id: "feePayer", state: "skipped", latencyMs: null, detail: supported.detail };
    accounts = supported.accounts.map((account) => ({ account, purse: { main_purse_under_account_hash: `account-hash-${account}` } }));
    networkSpecific = supported.networkSpecific;
  }
  const answers = await Promise.all(
    accounts.map(({ purse }) =>
      probe(fetchFn, o.nodeUrl, { method: "POST", accept: "application/json", body: queryBalance(purse) }, o.timeoutMs, o.now),
    ),
  );
  const balances = accounts.flatMap(({ account }, i) => {
    const motes = readBalance(answers[i]!);
    return motes === null ? [] : [{ account, motes }];
  });
  const verdict = judgeFeePayer(balances, networkSpecific);
  return {
    id: "feePayer",
    ...verdict,
    latencyMs: verdict.state === "skipped" ? null : Math.max(0, Math.round(o.now() - started)),
  };
}

/**
 * Run the five checks: four against `gateway`, and the fee payer of the
 * facilitator that settles its payments (`o.feePayer`, by default the
 * registry's). Never rejects: a failed request is a failed (or, for the fee
 * payer, skipped) check.
 */
export async function checkGateway(gateway: string = STATUS_GATEWAY_URL, o: CheckOptions = {}): Promise<StatusReport> {
  const fetchFn = o.fetch ?? fetch;
  const now = o.now ?? (() => performance.now());
  const timeoutMs = o.timeoutMs ?? CHECK_TIMEOUT_MS;
  const origin = new URL(gateway).origin;
  const get = (path: string) => probe(fetchFn, origin + path, { method: "GET", accept: "application/json" }, timeoutMs, now);
  const post = (path: string, body: unknown, accept = "application/json") =>
    probe(fetchFn, origin + path, { method: "POST", accept, body }, timeoutMs, now);

  const [discoveryProbe, mcpProbe, upstreamProbe, feePayer] = await Promise.all([
    get("/.well-known/x402.json"),
    post("/mcp", INITIALIZE, "application/json, text/event-stream"),
    get("/health"),
    checkFeePayer(fetchFn, {
      feePayer: o.feePayer ?? STATUS_FEE_PAYER,
      nodeUrl: o.nodeUrl ?? STATUS_NODE_URL,
      network: o.network ?? STATUS_NETWORK,
      timeoutMs,
      now,
    }),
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
    feePayer,
  ];

  return {
    gateway: origin,
    checkedAt: (o.date?.() ?? new Date()).toISOString(),
    overall: overallOf(checks),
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
