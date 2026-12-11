import type { GatewayPrices } from "./gateway-prices";
import { TOKEN_LABELS, type Gateway } from "./gateways";

/**
 * The rows of the public test gateway card on the homepage: one per registry
 * tool, in registry order, from the live prices of lib/gateway-prices.ts.
 * Pure, so every fallback (no prices, a tool not listed, no dollar price, no
 * token price) is tested in lib/home-prices.test.ts.
 */
export interface HomePriceRow {
  /** The registry tool (GatewayTool.id). */
  toolId: string;
  /** False when the gateway does not list the tool right now. */
  listed: boolean;
  /** Dollars per call, as shown ("$0.01"); null when the gateway gives no dollar price. */
  usd: string | null;
  /** The price in the gateway's preferred token ("5.85 test WCSPR"); null when no registry token has a price. */
  amount: string | null;
}

/** How the card names a registry token: "test WCSPR" on testnet, "WCSPR" on mainnet, and CasCet's own token by its full label. */
export function tokenName(gateway: Gateway, assetHash: string): string | null {
  const asset = gateway.assets.find((a) => a.hash === assetHash);
  if (!asset) return null;
  if (asset.issuer === "cascet-test") return TOKEN_LABELS.cx402;
  return gateway.network === "casper:casper-test" ? `test ${asset.symbol}` : asset.symbol;
}

/** The card's rows, or null when there are no prices for this gateway (the card then shows a fallback). */
export function homePriceRows(gateway: Gateway, prices: GatewayPrices | null): HomePriceRow[] | null {
  if (prices === null || prices.gatewayId !== gateway.id) return null;
  return gateway.tools.map((tool) => {
    const price = prices.tools.find((t) => t.toolId === tool.id);
    if (!price || !price.listed) return { toolId: tool.id, listed: false, usd: null, amount: null };
    const preferred = price.prices.find((p) => tokenName(gateway, p.asset) !== null);
    return {
      toolId: tool.id,
      listed: true,
      usd: price.usd === null ? null : `$${price.usd}`,
      amount: preferred ? `${preferred.amount} ${tokenName(gateway, preferred.asset)}` : null,
    };
  });
}
