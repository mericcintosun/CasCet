/**
 * The live prices of a listed gateway, condensed for /connect (read on the server by lib/gateways/prices.ts), and
 * the dollar value of an amount at a quoted rate.
 */
import type { GatewayPrices } from "../gateways/prices";
import type { CasperNetwork, Gateway } from "../gateways/registry";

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
 * Condense getGatewayPrices() (lib/gateways/prices.ts) for /connect. Null when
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
