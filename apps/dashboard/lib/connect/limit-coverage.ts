/**
 * The per-call limit against a listed gateway's live prices: which tools one call may pay for, and the whole-token
 * limit that would cover them all. It drives the line under the amounts of the /connect setup. Exact
 * integer math (BigInt), pure and unit-tested. It answers only when exactly one allowed token is priced for every
 * tool with the decimals of the form, so a claim is never made about a token the gateway does not price.
 */
import type { GatewayPrices } from "../gateways/prices";
import { rawToTokens } from "./amounts";
import type { GatewayQuote } from "./quote";

/** The listed tools of a quote, in the order of its prices (gatewayQuote keeps the listed tools in registry order). */
export interface QuoteTools {
  gatewayId: string;
  toolIds: string[];
}

/** The tool ids behind a gatewayQuote() of these prices: its listed tools, in order. */
export function quoteToolsOf(prices: GatewayPrices | null): QuoteTools | null {
  if (!prices) return null;
  return { gatewayId: prices.gatewayId, toolIds: prices.tools.filter((t) => t.listed).map((t) => t.toolId) };
}

export interface CoveredTool {
  toolId: string;
  /** Price in raw units. */
  raw: string;
  /** Price in whole tokens, exact ("5.85"). */
  tokens: string;
  /** The per-call limit lets a call to it through. */
  pass: boolean;
}

export interface LimitCoverage {
  /** The allowed token's package hash, symbol and decimals. */
  asset: string;
  symbol: string;
  decimals: number;
  /** Every listed tool, cheapest first (ties keep registry order). */
  tools: CoveredTool[];
  passCount: number;
  /** The smallest whole-token limit that lets a call to every tool through ("12" for a highest price of 11.7). */
  enough: string;
}

export function limitCoverage(
  quote: GatewayQuote | null,
  tools: QuoteTools | null,
  allowedAssets: readonly string[],
  decimals: number,
  perCallRaw: string | null,
): LimitCoverage | null {
  if (!quote || !tools || tools.gatewayId !== quote.gatewayId) return null;
  const quoted = quote.tokens.filter((t) => allowedAssets.includes(t.asset));
  if (quoted.length !== 1) return null;
  const token = quoted[0]!;
  if (token.decimals !== decimals || token.pricesRaw.length === 0 || token.pricesRaw.length !== tools.toolIds.length) return null;
  const cap = perCallRaw && /^\d{1,40}$/.test(perCallRaw) ? BigInt(perCallRaw) : null;
  const rows = token.pricesRaw
    .map((raw, i) => ({ toolId: tools.toolIds[i]!, raw, tokens: rawToTokens(raw, token.decimals), pass: cap === null || BigInt(raw) <= cap }))
    .sort((a, b) => (BigInt(a.raw) < BigInt(b.raw) ? -1 : BigInt(a.raw) > BigInt(b.raw) ? 1 : 0));
  const unit = 10n ** BigInt(token.decimals);
  const max = BigInt(rows[rows.length - 1]!.raw);
  return {
    asset: token.asset,
    symbol: token.symbol,
    decimals: token.decimals,
    tools: rows,
    passCount: rows.filter((r) => r.pass).length,
    enough: ((max + unit - 1n) / unit).toString(),
  };
}
