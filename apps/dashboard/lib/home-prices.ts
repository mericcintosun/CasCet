import type { GatewayPrices } from "./gateway-prices";
import { TOKEN_LABELS, type Gateway } from "./gateways";

/**
 * The rows of the homepage's live price panel ("Try it on testnet") and of the sellers' price stepper: one per
 * registry tool, in registry order, from the live prices of lib/gateway-prices.ts. Numbers stay exact decimal
 * strings; the page formats them in its language. Pure, so every fallback (no prices, a tool not listed, no
 * dollar price, no token price) is tested in lib/home-prices.test.ts.
 */
export interface HomePriceRow {
  /** The registry tool (GatewayTool.id). */
  toolId: string;
  /** False when the gateway does not list the tool right now. */
  listed: boolean;
  /** US dollars per call, an exact decimal ("0.01"); null when the gateway gives no dollar price. */
  usd: string | null;
  /** The price in the gateway's preferred registry token, in whole tokens ("5.85"); null when no registry token has a price. */
  amount: string | null;
  /** How the page names that token ("test WCSPR", "CX402 (CasCet test token)"); null when `amount` is null. */
  token: string | null;
  /** Tokens per US dollar that the preferred price implies ("585"); null without a dollar price. */
  perUsd: string | null;
}

/** How the page names a registry token: "test WCSPR" on testnet, "WCSPR" on mainnet, and CasCet's own token by its full label. */
export function tokenName(gateway: Gateway, assetHash: string): string | null {
  const asset = gateway.assets.find((a) => a.hash === assetHash);
  if (!asset) return null;
  if (asset.issuer === "cascet-test") return TOKEN_LABELS.cx402;
  return gateway.network === "casper:casper-test" ? `test ${asset.symbol}` : asset.symbol;
}

/** The rows, or null when there are no prices for this gateway (the panel then shows a fallback). */
export function homePriceRows(gateway: Gateway, prices: GatewayPrices | null): HomePriceRow[] | null {
  if (prices === null || prices.gatewayId !== gateway.id) return null;
  return gateway.tools.map((tool) => {
    const price = prices.tools.find((t) => t.toolId === tool.id);
    if (!price || !price.listed) return { toolId: tool.id, listed: false, usd: null, amount: null, token: null, perUsd: null };
    const preferred = price.prices.find((p) => tokenName(gateway, p.asset) !== null);
    return {
      toolId: tool.id,
      listed: true,
      usd: price.usd,
      amount: preferred ? preferred.amount : null,
      token: preferred ? tokenName(gateway, preferred.asset) : null,
      perUsd: preferred && price.usd !== null ? preferred.perUsd : null,
    };
  });
}
