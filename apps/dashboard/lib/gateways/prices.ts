import type { Gateway } from "./registry";
import { withTimeout } from "../shared/timeout";

/**
 * Live prices of a registry gateway's tools, read on the server.
 *
 * Two documents of the gateway are read and cached by Next for
 * PRICES_REVALIDATE_SECONDS:
 *
 *   discovery  gateway.discoveryUrl (/.well-known/x402.json)  the amount of each tool in each token
 *   pricing    /pricing on the same origin                      the USD price of each tool (the
 *                                                               x402 document does not carry it)
 *
 * Each read, body included, ends within PRICES_TIMEOUT_MS. A timer bounds it,
 * not only the request's abort signal, because Next drops that signal when it
 * refetches a stale entry for ISR.
 *
 * Trust rule: from the gateway only prices, token symbols and decimals are
 * used, and only for tools, tokens, network and seller that lib/gateways/registry.ts
 * lists. Names and descriptions in the documents are never read. A symbol or
 * decimals value that differs from the registry drops that token, so a
 * gateway cannot relabel a token on this site.
 *
 * Server-side only (server components, route handlers). Never throws: a gateway
 * that is down, slow or sends something unexpected gives null.
 */

/** How long Next reuses a gateway's documents before it asks again, in seconds (60-300 by design). */
export const PRICES_REVALIDATE_SECONDS = 120;
/** Deadline for each read from the gateway, from the request to the end of the body. */
export const PRICES_TIMEOUT_MS = 5_000;

const USER_AGENT = "cascet-site/1 (+https://cascet.vercel.app/tools)";
/** Longest body read: in bytes when the gateway announces a Content-Length, then in UTF-16 code units. The documents are a few kB. */
const MAX_BODY_LENGTH = 512_000;
/** Items of a discovery document that are read; a gateway lists a handful. */
const MAX_ITEMS_READ = 500;
/** Allowed clock skew for a gateway's `lastUpdated`. */
const MAX_CLOCK_SKEW_MS = 5 * 60_000;
/** Fraction digits of `perUsd`. */
const RATE_DIGITS = 6;

const RAW_AMOUNT = /^\d{1,40}$/;
const USD_PRICE = /^\$(\d{1,9})(?:\.(\d{1,9}))?$/;
const DECIMALS = /^\d{1,2}$/;
const TOOL_PATH = /^\/tools\/([A-Za-z0-9_.%-]{1,128})$/;

export interface AssetPrice {
  /** The registry token: bare 64-hex package hash. */
  asset: string;
  /** Ticker, as the gateway reports it (always equal to the registry's). */
  symbol: string;
  /** Decimals, as the gateway reports them (always equal to the registry's). */
  decimals: number;
  /** The price in raw units, an integer string ("5850000000"). */
  amountRaw: string;
  /** The price in whole tokens, exact ("5.85"). */
  amount: string;
  /** Tokens per US dollar that this price implies ("585"), rounded to 6 decimals; null without a USD price. */
  perUsd: string | null;
}

export interface ToolPrice {
  /** The registry tool (GatewayTool.id). */
  toolId: string;
  /** False when the gateway does not list this tool right now. */
  listed: boolean;
  /** US dollars per call, an exact decimal string ("0.01"); null when the gateway does not say. Show it as `$${usd}`. */
  usd: string | null;
  /** The price in each accepted registry token, in the gateway's order (its preferred token first). */
  prices: AssetPrice[];
}

export interface GatewayPrices {
  /** The registry gateway (Gateway.id). */
  gatewayId: string;
  /** When the gateway produced its discovery document (ISO 8601): the date of these prices. */
  asOf: string;
  /** One entry per registry tool, in registry order. */
  tools: ToolPrice[];
}

export interface PriceFetchOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
  revalidateSeconds?: number;
  /** Wall clock, for `asOf` when the gateway gives no usable time. */
  now?: () => Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Raw integer units → exact decimal string: ("5850000000", 9) → "5.85", ("1", 0) → "1". */
export function formatUnits(raw: bigint | string, decimals: number): string {
  const value = typeof raw === "bigint" ? raw : BigInt(raw);
  if (decimals <= 0) return value.toString();
  const base = 10n ** BigInt(decimals);
  const fraction = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${value / base}.${fraction}` : (value / base).toString();
}

/** Tokens per US dollar: (amountRaw / 10^decimals) / usd, rounded half up to RATE_DIGITS digits. */
function perUsdOf(amountRaw: string, decimals: number, usd: string | null): string | null {
  if (usd === null) return null;
  const [whole, fraction = ""] = usd.split(".");
  const usdUnits = BigInt(whole + fraction);
  if (usdUnits === 0n) return null;
  const numerator = BigInt(amountRaw) * 10n ** BigInt(fraction.length + RATE_DIGITS);
  const denominator = usdUnits * 10n ** BigInt(decimals);
  return formatUnits((numerator * 2n + denominator) / (2n * denominator), RATE_DIGITS);
}

/** "$0.01" → "0.01"; anything else → null. */
function readUsd(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = USD_PRICE.exec(value.trim());
  if (!match) return null;
  return match[2] ? `${match[1]}.${match[2]}` : match[1]!;
}

function readDecimals(value: unknown): number | null {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !DECIMALS.test(text)) return null;
  const n = Number(text);
  return n <= 18 ? n : null;
}

/** The registry tool id of a discovery item's resource, when it is a tool route on the gateway's own origin. */
function toolIdOf(resource: unknown, origin: string, toolIds: ReadonlySet<string>): string | null {
  if (typeof resource !== "string") return null;
  try {
    const url = new URL(resource);
    const match = url.origin === origin ? TOOL_PATH.exec(url.pathname) : null;
    const id = match ? decodeURIComponent(match[1]!) : null;
    return id !== null && toolIds.has(id) ? id : null;
  } catch {
    return null;
  }
}

/** The USD price of each registry tool in a /pricing document. */
function readUsdPrices(pricing: unknown, toolIds: ReadonlySet<string>): Map<string, string> {
  const out = new Map<string, string>();
  if (!isRecord(pricing) || !Array.isArray(pricing.tools)) return out;
  for (const tool of pricing.tools.slice(0, MAX_ITEMS_READ)) {
    if (!isRecord(tool) || typeof tool.name !== "string" || !toolIds.has(tool.name) || out.has(tool.name)) continue;
    const usd = readUsd(tool.priceUsd);
    if (usd !== null) out.set(tool.name, usd);
  }
  return out;
}

/**
 * Build the prices of `gateway` from its discovery document and, optionally,
 * its /pricing document. Pure, for tests. Null when `discovery` is not an x402
 * discovery document.
 */
export function readGatewayPrices(gateway: Gateway, discovery: unknown, pricing: unknown, fetchedAt: Date): GatewayPrices | null {
  if (!isRecord(discovery) || !Array.isArray(discovery.items)) return null;
  const origin = new URL(gateway.discoveryUrl).origin;
  const toolIds = new Set(gateway.tools.map((t) => t.id));
  const usdPrices = readUsdPrices(pricing, toolIds);

  const found = new Map<string, AssetPrice[]>();
  let asOf: number | null = null;
  for (const item of discovery.items.slice(0, MAX_ITEMS_READ)) {
    if (!isRecord(item)) continue;
    const toolId = toolIdOf(item.resource, origin, toolIds);
    if (toolId === null || found.has(toolId)) continue;
    const usd = usdPrices.get(toolId) ?? null;
    const prices: AssetPrice[] = [];
    for (const accept of Array.isArray(item.accepts) ? item.accepts : []) {
      if (!isRecord(accept) || accept.network !== gateway.network || accept.payTo !== gateway.payTo) continue;
      const hash = typeof accept.asset === "string" ? accept.asset.trim().toLowerCase().replace(/^hash-/, "") : "";
      const asset = gateway.assets.find((a) => a.hash === hash);
      const extra = isRecord(accept.extra) ? accept.extra : {};
      const decimals = readDecimals(extra.decimals);
      const amountRaw = typeof accept.amount === "string" && RAW_AMOUNT.test(accept.amount) ? accept.amount : null;
      if (!asset || extra.symbol !== asset.symbol || decimals !== asset.decimals || amountRaw === null || BigInt(amountRaw) === 0n) continue;
      if (prices.some((p) => p.asset === asset.hash)) continue;
      prices.push({
        asset: asset.hash,
        symbol: asset.symbol,
        decimals,
        amountRaw,
        amount: formatUnits(amountRaw, decimals),
        perUsd: perUsdOf(amountRaw, decimals, usd),
      });
    }
    found.set(toolId, prices);
    const updated = typeof item.lastUpdated === "string" ? Date.parse(item.lastUpdated) : NaN;
    if (Number.isFinite(updated) && updated <= fetchedAt.getTime() + MAX_CLOCK_SKEW_MS) asOf = Math.max(asOf ?? 0, updated);
  }

  return {
    gatewayId: gateway.id,
    asOf: new Date(asOf ?? fetchedAt.getTime()).toISOString(),
    tools: gateway.tools.map((tool) => {
      const prices = found.get(tool.id);
      return { toolId: tool.id, listed: prices !== undefined, usd: prices ? (usdPrices.get(tool.id) ?? null) : null, prices: prices ?? [] };
    }),
  };
}

/** The gateway's /pricing document: the CasCet gateway serves it on the origin of its discovery document. */
export function pricingUrlOf(gateway: Gateway): string {
  return new URL("/pricing", gateway.discoveryUrl).href;
}

/** GET a JSON document; undefined on any failure (network, timeout, non-200, oversized or invalid body). */
async function readJson(url: string, o: PriceFetchOptions): Promise<unknown> {
  const ms = o.timeoutMs ?? PRICES_TIMEOUT_MS;
  const read = async (): Promise<unknown> => {
    const res = await (o.fetch ?? fetch)(url, {
      headers: { accept: "application/json", "user-agent": USER_AGENT },
      // A redirect is an answer to judge (not 200), never a place to follow.
      redirect: "manual",
      signal: AbortSignal.timeout(ms),
      next: { revalidate: o.revalidateSeconds ?? PRICES_REVALIDATE_SECONDS },
    });
    if (res.status !== 200) return undefined;
    // A body announced as too large is not read at all.
    if (Number(res.headers.get("content-length")) > MAX_BODY_LENGTH) {
      res.body?.cancel().catch(() => undefined);
      return undefined;
    }
    const body = await res.text();
    return body.length > MAX_BODY_LENGTH ? undefined : JSON.parse(body);
  };
  try {
    // The signal alone is not enough: Next drops it when it refetches a stale cache entry (ISR), so the
    // whole read (headers and body) also races a timer that Next cannot remove.
    return await withTimeout(read(), ms, () => new Error(`${url}: no answer within ${ms} ms`));
  } catch {
    return undefined;
  }
}

/**
 * The live prices of a registry gateway's tools, or null when its discovery
 * document cannot be read. Never throws. When only /pricing fails, the token
 * amounts are still returned, with `usd` and `perUsd` null.
 *
 * Use it in a server component; a page that shows these prices should also
 * `export const revalidate = 120` so it is rebuilt as often as the data.
 */
export async function getGatewayPrices(gateway: Gateway, o: PriceFetchOptions = {}): Promise<GatewayPrices | null> {
  try {
    const [discovery, pricing] = await Promise.all([readJson(gateway.discoveryUrl, o), readJson(pricingUrlOf(gateway), o)]);
    if (discovery === undefined) return null;
    return readGatewayPrices(gateway, discovery, pricing ?? null, (o.now ?? (() => new Date()))());
  } catch {
    return null;
  }
}
