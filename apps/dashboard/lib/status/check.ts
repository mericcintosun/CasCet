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
 *
 * This module sends the requests and keeps a report for a short time. Beside it: target.ts (what is checked),
 * readings.ts (what the gateway's answers say), fee-payer.ts (who pays the network fee and what that account
 * holds) and report.ts (the report and its overall state).
 */
import type { CasperNetwork, GatewayFeePayer } from "../gateways/registry";
import { isTimeoutError, timeoutSignal } from "../shared/timeout";
import { SITE_URL } from "../site/constants";
import { judgeFeePayer, readBalance, readSupported } from "./fee-payer";
import { readDiscovery, readMcp, readPaywall, readUpstream, type Probe } from "./readings";
import { overallOf, type CheckResult, type StatusReport } from "./report";
import { STATUS_FEE_PAYER, STATUS_GATEWAY_URL, STATUS_NETWORK, STATUS_NODE_URL } from "./target";

/** Deadline for each request. */
export const CHECK_TIMEOUT_MS = 6_000;

/** How long a report is reused before the gateway is asked again. */
export const STATUS_TTL_MS = 30_000;

/** Longest body read from the gateway (UTF-16 code units); its discovery document is a few kB. */
const MAX_BODY_LENGTH = 512_000;

const USER_AGENT = `cascet-status/1 (+${SITE_URL}/tools)`;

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
