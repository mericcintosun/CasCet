/**
 * The per-call and session limits against a listed gateway's live prices: which tools one call may pay for, and
 * how many paid calls the session limit covers. It drives the line under the amounts of the /connect setup. Exact
 * integer math (BigInt), pure and unit-tested. It answers only when exactly one allowed token is priced for every
 * tool with the decimals of the form, the same rule as limitHints() in lib/connect-config.ts.
 */
import { rawToTokens, type GatewayQuote } from "./connect-config";
import type { GatewayPrices } from "./gateway-prices";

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
  /** The highest price, in raw units: the far end of the ruler is drawn from it. */
  maxRaw: string;
  /**
   * How many paid calls the session limit covers, at the highest and at the lowest price a call may pay. Null
   * without a session limit or when the per-call limit refuses every tool.
   */
  sessionCalls: { atHighest: number; atLowest: number } | null;
}

export function limitCoverage(
  quote: GatewayQuote | null,
  tools: QuoteTools | null,
  allowedAssets: readonly string[],
  decimals: number,
  perCallRaw: string | null,
  sessionRaw: string | null,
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
  const passing = rows.filter((r) => r.pass).map((r) => BigInt(r.raw));
  const session = sessionRaw && /^\d{1,40}$/.test(sessionRaw) ? BigInt(sessionRaw) : null;
  const sessionCalls =
    session !== null && passing.length > 0
      ? { atHighest: Number(session / passing[passing.length - 1]!), atLowest: Number(session / passing[0]!) }
      : null;
  return {
    asset: token.asset,
    symbol: token.symbol,
    decimals: token.decimals,
    tools: rows,
    passCount: passing.length,
    maxRaw: rows[rows.length - 1]!.raw,
    sessionCalls,
  };
}
