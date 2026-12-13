import { existsSync } from "node:fs";
import { join } from "node:path";
import { cascetConfigSchema, OFFICIAL_WCSPR_PACKAGES, type CascetConfig, type PaymentReceipt } from "@cascet/core";
import { ReceiptStore, startGateway, type AdmissionDecision, type RunningGateway } from "@cascet/gateway";
import { isSku, priceUsd, rateFresh, SKUS, type AssetId } from "../catalog.js";
import { MAINNET, TESTNET } from "../config.js";
import { logSafe, type CloudContext } from "../context.js";
import { CATALOG_TOOL, createBillingUpstream } from "./mcp-server.js";

/**
 * CasCet's own billing gateway (design §0 "Selling", §6): a normal CasCet
 * gateway in front of the in-process billing MCP server. Every SKU settles
 * BEFORE its tool runs; payTo is CasCet's revenue account (an account hash: no
 * key on the box); the asset is the official WCSPR (CX402 on testnet only).
 */

/** CasCet's own testnet x402 token (testnet only). */
export const CX402_TESTNET_PACKAGE = "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";
export const BILLING_GATEWAY_NAME = "cascet-billing";
export const BILLING_BASE_PATH = "/pay";
/** The env name the facilitator key reaches the gateway under (never written to any file). */
const FACILITATOR_KEY_ENV = "CASCET_BILLING_FACILITATOR_KEY";

export interface BillingGatewayOptions {
  /** Replace fetch for every facilitator request (tests). */
  facilitatorFetch?: typeof fetch;
}

/** The assets the billing gateway accepts on this network, in order of preference. */
export function billingAssetIds(cfg: CloudContext["config"]): AssetId[] {
  return cfg.network === TESTNET && cfg.assets.cx402 ? ["wcspr", "cx402"] : ["wcspr"];
}

/** Package hash (bare hex) of a billing asset on the configured network. */
export function billingAssetPackage(cfg: CloudContext["config"], id: AssetId): string {
  if (id === "cx402") {
    if (cfg.network !== TESTNET) throw new Error("CX402 is a test token: testnet only");
    return CX402_TESTNET_PACKAGE;
  }
  const pkg = OFFICIAL_WCSPR_PACKAGES[cfg.network];
  if (!pkg) throw new Error(`no official WCSPR package is known for ${cfg.network}`);
  return pkg;
}

/** The billing CascetConfig built from the cloud config. */
export function billingGatewayConfig(cfg: CloudContext["config"]): { config: CascetConfig; env: Record<string, string> } {
  const assets = billingAssetIds(cfg).map(id => {
    const rate = cfg.assets[id]!;
    const tokensPerUsd = Number(rate.tokensPerUsd);
    if (!(tokensPerUsd > 0)) throw new Error(`assets.${id}.tokensPerUsd must be positive`);
    return id === "wcspr"
      ? { id, packageHash: `hash-${billingAssetPackage(cfg, id)}`, name: "Wrapped CSPR", symbol: "WCSPR", decimals: 9, version: "1", tokensPerUsd }
      : { id, packageHash: `hash-${billingAssetPackage(cfg, id)}`, name: "CasCet X402 Token", symbol: "CX402", decimals: 9, version: "1", tokensPerUsd };
  });
  const env: Record<string, string> = {};
  const facilitator: Record<string, unknown> = { url: cfg.facilitator.url };
  if (cfg.facilitator.apiKey !== undefined) {
    env[FACILITATOR_KEY_ENV] = cfg.facilitator.apiKey;
    facilitator.apiKey = `\${${FACILITATOR_KEY_ENV}}`;
  }
  const tools = Object.fromEntries(SKUS.map(sku => [sku, { price: priceUsd(cfg, sku), settleBeforeExecute: true }]));
  const config = cascetConfigSchema.parse({
    name: BILLING_GATEWAY_NAME,
    // Never started: createUpstreamTransport replaces it with the in-process billing server.
    upstream: { type: "stdio", command: "node", args: [] },
    network: cfg.network,
    payTo: cfg.revenue.payTo,
    assets,
    facilitator,
    pricing: { tools, freeTools: [CATALOG_TOOL] },
    // The same dedicated loopback address as the tenant gateways (the egress rules allow only it).
    host: cfg.hosted.tenantHost,
    port: 0,
    publicUrl: cfg.publicOrigin,
    receipts: { expose: "off" },
    ...(cfg.settlementNodeUrl ? { settlement: { nodeUrl: cfg.settlementNodeUrl } } : {}),
  });
  return { config, env };
}

/** Admission of billing calls: paid SKUs only while sales are open, rates fresh, and mainnet fully unlocked. */
export function billingAdmission(ctx: Pick<CloudContext, "config" | "flags" | "now">, kind: "free" | "paid"): AdmissionDecision {
  if (kind === "free") return { ok: true };
  const cfg = ctx.config;
  if (!cfg.billing.salesOpen) return { ok: false, httpStatus: 503, message: "sales are closed right now; nothing was charged", status: "sales_closed" };
  if (cfg.network === MAINNET && !ctx.flags.mainnetBilling) {
    return { ok: false, httpStatus: 503, message: "mainnet billing is not enabled; nothing was charged", status: "mainnet_locked" };
  }
  const now = ctx.now();
  if (!billingAssetIds(cfg).every(id => rateFresh(cfg, id, now))) {
    return { ok: false, httpStatus: 503, message: "rate out of date; nothing was charged", status: "rate_stale", retryAfterS: 3600 };
  }
  return { ok: true };
}

/** The receipt hook: a settled SKU receipt becomes a payment and its grant (idempotent by receipt id). */
export function billingReceiptHandler(ctx: Pick<CloudContext, "config" | "ledger" | "log">): (receipt: PaymentReceipt) => void {
  return receipt => {
    if (receipt.status !== "settled" || !receipt.txHash || !isSku(receipt.tool)) return;
    if (receipt.payTo.toLowerCase() !== ctx.config.revenue.payTo || receipt.network !== ctx.config.network) {
      ctx.log.error(`billing receipt ${logSafe(receipt.id, 80)} is not for this revenue account or network; nothing granted`);
      return;
    }
    try {
      const recorded = ctx.ledger.recordPayment({ receipt, sku: receipt.tool });
      if (recorded.created) ctx.log.info(`billing: ${recorded.sku} paid (payment ${recorded.paymentId}, tx ${recorded.txHash})`);
    } catch (err) {
      ctx.log.error(`billing: recording payment ${logSafe(receipt.id, 80)} failed: ${logSafe(err)}`);
    }
  };
}

export function billingReceiptsPath(ctx: Pick<CloudContext, "config">): string {
  return join(ctx.config.dataDir, "billing", "receipts.jsonl");
}

/** Replay the receipts log through the hook (grants a settled receipt the last run did not record). */
export function replayBillingReceipts(ctx: Pick<CloudContext, "config" | "ledger" | "log">): number {
  const path = billingReceiptsPath(ctx);
  if (!existsSync(path)) return 0;
  const handle = billingReceiptHandler(ctx);
  const receipts = new ReceiptStore(path).list();
  for (const receipt of receipts) handle(receipt);
  return receipts.length;
}

export async function startBillingGateway(ctx: CloudContext, opts: BillingGatewayOptions = {}): Promise<RunningGateway> {
  const { config, env } = billingGatewayConfig(ctx.config);
  replayBillingReceipts(ctx);
  const handle = billingReceiptHandler(ctx);
  return startGateway(config, {
    createUpstreamTransport: () => createBillingUpstream(ctx),
    receiptsPath: billingReceiptsPath(ctx),
    basePath: BILLING_BASE_PATH,
    env,
    ...(opts.facilitatorFetch ? { facilitatorFetch: opts.facilitatorFetch } : {}),
    onReceipt: receipt => handle(receipt),
    admission: ({ kind }) => billingAdmission(ctx, kind),
    onFatal: error => ctx.log.error(`billing gateway stopped: ${logSafe(error)}`),
  });
}
