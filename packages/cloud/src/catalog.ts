import { usdPriceToTokenUnits } from "@cascet/core";
import type { CloudConfig } from "./config.js";

/**
 * What CasCet Cloud sells (design §3). Every price here is a PLACEHOLDER:
 * `testnetUsd` is what test wallets pay on testnet; `listUsdPlaceholder` is
 * shown only to the owner and never published until he sets real prices.
 */

export const SKUS = [
  "hosted_gateway_month",
  "team_month",
  "support_month",
  "credit_small",
  "credit_large",
  "setup_quickstart",
  "setup_full",
  "support_block_5h",
] as const;

export type Sku = (typeof SKUS)[number];
export type Product = "hosted_gateway" | "team" | "support";
export type SkuKind = "subscription" | "credit" | "package";
export type AssetId = "wcspr" | "cx402";

export interface CatalogEntry {
  sku: Sku;
  kind: SkuKind;
  title: string;
  /** subscription: the product extended by `days`. */
  product?: Product;
  days?: number;
  /** package (and support_month): an order with this many hours. */
  orderHours?: number;
  /** Default price on testnet (USD string). */
  testnetUsd: string;
  /** PLACEHOLDER list price; owner's view only. */
  listUsdPlaceholder: string;
}

export const CATALOG: Readonly<Record<Sku, CatalogEntry>> = {
  hosted_gateway_month: {
    sku: "hosted_gateway_month",
    kind: "subscription",
    title: "Hosted gateway, 30 days",
    product: "hosted_gateway",
    days: 30,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $49",
  },
  team_month: {
    sku: "team_month",
    kind: "subscription",
    title: "Team control panel, 30 days",
    product: "team",
    days: 30,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $99",
  },
  support_month: {
    sku: "support_month",
    kind: "subscription",
    title: "Support, 30 days (4 hours)",
    product: "support",
    days: 30,
    orderHours: 4,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $290",
  },
  credit_small: { sku: "credit_small", kind: "credit", title: "Prepaid credit (small)", testnetUsd: "$0.01", listUsdPlaceholder: "PLACEHOLDER $50" },
  credit_large: { sku: "credit_large", kind: "credit", title: "Prepaid credit (large)", testnetUsd: "$0.05", listUsdPlaceholder: "PLACEHOLDER $200" },
  setup_quickstart: {
    sku: "setup_quickstart",
    kind: "package",
    title: "Setup: quickstart (8 hours)",
    orderHours: 8,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $750",
  },
  setup_full: {
    sku: "setup_full",
    kind: "package",
    title: "Setup: full (20 hours)",
    orderHours: 20,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $1,900",
  },
  support_block_5h: {
    sku: "support_block_5h",
    kind: "package",
    title: "Support block (5 hours)",
    orderHours: 5,
    testnetUsd: "$0.01",
    listUsdPlaceholder: "PLACEHOLDER $450",
  },
};

export function isSku(value: unknown): value is Sku {
  return typeof value === "string" && (SKUS as readonly string[]).includes(value);
}

/** Configured price, else the testnet default. On mainnet a configured price is required. */
export function priceUsd(cfg: Pick<CloudConfig, "catalog" | "network">, sku: Sku): string {
  const configured = cfg.catalog.prices[sku];
  if (configured !== undefined) return configured;
  if (cfg.network !== "casper:casper-test") throw new Error(`no price is configured for ${sku} on ${cfg.network}`);
  return CATALOG[sku].testnetUsd;
}

/** Decimals of the official Wrapped CSPR and of CX402. */
export const TOKEN_DECIMALS = 9;

/** Raw token units for one purchase of `sku` in `assetId` at the configured rate (rounded down, never 0). */
export function tokenAmountRaw(cfg: Pick<CloudConfig, "catalog" | "network" | "assets">, sku: Sku, assetId: AssetId): bigint {
  const rate = cfg.assets[assetId];
  if (!rate) throw new Error(`asset ${assetId} is not configured`);
  return usdPriceToTokenUnits(priceUsd(cfg, sku), { tokensPerUsd: rate.tokensPerUsd as unknown as number, decimals: TOKEN_DECIMALS });
}

/** Whether the configured rate of `assetId` is younger than its rateMaxAgeHours. */
export function rateFresh(cfg: Pick<CloudConfig, "assets">, assetId: AssetId, now: Date): boolean {
  const rate = cfg.assets[assetId];
  if (!rate) return false;
  const setAt = Date.parse(rate.rateSetAt);
  if (!Number.isFinite(setAt) || setAt > now.getTime() + 5 * 60_000) return false;
  return now.getTime() - setAt <= rate.rateMaxAgeHours * 3_600_000;
}
