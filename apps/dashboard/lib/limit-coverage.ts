/**
 * The per-call and session limits against a listed gateway's live prices: which tools one call may pay for, and
 * how many paid calls the session limit covers. It drives the price ruler of the /connect Limits step. Exact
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

/**
 * The far end of the price ruler, in whole tokens: a round number half again above the highest price, so the
 * dearest tool never sits on the edge. It depends on the prices only: a limit past it pins the slider at the end
 * instead of stretching the scale under the visitor's pointer. Display only (floating point).
 */
export function rulerEnd(maxPriceTokens: number): number {
  const top = maxPriceTokens * 1.5;
  if (!(top > 0) || !Number.isFinite(top)) return 1;
  const half = 10 ** Math.floor(Math.log10(top)) / 2;
  return Number((Math.ceil(top / half) * half).toPrecision(12));
}

/** The slider step of a ruler: about 1/400 of it, rounded to 1, 2 or 5 times a power of ten (0.05 for a 20-token ruler). */
export function rulerStep(end: number): number {
  const raw = end / 400;
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999) ?? 10 * power;
  return Number(nice.toPrecision(12));
}

/** A slider value as the amount field writes it: the step's decimals at most, no float noise ("5.85", not "5.8500000001"). */
export function stepValueText(value: number, step: number): string {
  const digits = Math.max(0, Math.min(18, Math.ceil(-Math.log10(step) - 1e-9)));
  return value.toFixed(digits).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

/** Where a value sits on the ruler, from 0 to 100 (percent of its width), clamped. */
export function rulerPercent(value: number, end: number): number {
  if (!(end > 0) || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, (value / end) * 100));
}
