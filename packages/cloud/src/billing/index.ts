import { existsSync } from "node:fs";
import { Router, type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { ReceiptStore, type RunningGateway } from "@cascet/gateway";
import { CATALOG, isSku, SKUS, tokenAmountRaw, type Product } from "../catalog.js";
import { logSafe, sendError, type CloudContext, type CloudModule } from "../context.js";
import { nanoToUsd } from "../money.js";
import { createProxyHandler } from "../proxy.js";
import { byIp, limitOptions } from "../rate-limit.js";
import {
  BILLING_BASE_PATH,
  billingAssetIds,
  billingAssetPackage,
  billingReceiptsPath,
  replayBillingReceipts,
  startBillingGateway,
  type BillingGatewayOptions,
} from "./gateway.js";

/**
 * Billing module (design §5 billing rows, §6): GET /v1/plans, GET /v1/account,
 * and /pay/* proxied to CasCet's own billing gateway.
 */

const PRODUCTS: readonly Product[] = ["hosted_gateway", "team", "support"];
/** Paths of the billing gateway reachable through /pay. */
const PAY_PATH = /^\/(mcp|pricing|tools\/[a-z0-9_]{1,64}|\.well-known\/x402\.json)(\?.*)?$/;
/** Longer than the slowest paid call (verify + settle-first + tool), shorter than the CLI's 200 s deadline. */
export const PAY_PROXY_TIMEOUT_MS = 195_000;

function attempt<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export function plansView(ctx: Pick<CloudContext, "config">, viewer: { admin?: boolean } = {}): Record<string, unknown> {
  const cfg = ctx.config;
  const assetIds = billingAssetIds(cfg);
  return {
    network: cfg.network,
    payTo: cfg.revenue.payTo,
    salesOpen: cfg.billing.salesOpen,
    // The rate is shown so a buyer can check the token amount against the USD price.
    assets: assetIds.map(id => ({
      id,
      packageHash: billingAssetPackage(cfg, id),
      symbol: id === "wcspr" ? "WCSPR" : "CX402",
      decimals: 9,
      tokensPerUsd: cfg.assets[id]!.tokensPerUsd,
      rateSetAt: cfg.assets[id]!.rateSetAt,
    })),
    plans: SKUS.map(sku => {
      const e = CATALOG[sku];
      const priceUsd = attempt(() => (cfg.catalog.prices[sku] ?? (cfg.network === "casper:casper-test" ? e.testnetUsd : null)) as string | null);
      return {
        sku,
        kind: e.kind,
        title: e.title,
        effect: {
          ...(e.product ? { product: e.product, days: e.days } : {}),
          ...(e.orderHours !== undefined ? { orderHours: e.orderHours } : {}),
          ...(e.kind === "credit" ? { credit: "the USD price paid" } : {}),
        },
        priceUsd,
        amountsRaw: Object.fromEntries(assetIds.map(id => [id, priceUsd === null ? null : attempt(() => tokenAmountRaw(cfg, sku, id).toString())])),
        purchaseUrl: `${cfg.publicOrigin}${BILLING_BASE_PATH}/tools/${sku}`,
        // The placeholder list price is the owner's (admin's) view only, and only once he turns showPrices on.
        ...(cfg.catalog.showPrices && viewer.admin ? { listUsd: e.listUsdPlaceholder } : {}),
      };
    }),
  };
}

export function accountView(ctx: Pick<CloudContext, "db" | "ledger" | "now">, accountId: string): Record<string, unknown> {
  const now = ctx.now();
  const entitlements = Object.fromEntries(PRODUCTS.map(p => [p, ctx.ledger.entitlementState(accountId, p, now)]));
  const creditNano = ctx.ledger.creditBalanceNano(accountId);
  const payments = ctx.db.sql
    .prepare(
      "SELECT payment_id, sku, network, asset, amount_raw, price_usd, tx_hash, settled_at FROM payments WHERE account_id = ? ORDER BY settled_at DESC, rowid DESC LIMIT 50",
    )
    .all(accountId)
    .map(r => {
      const row = r as Record<string, string>;
      return {
        paymentId: row.payment_id,
        sku: row.sku,
        network: row.network,
        asset: row.asset,
        amountRaw: row.amount_raw,
        priceUsd: row.price_usd,
        txHash: row.tx_hash,
        settledAt: row.settled_at,
      };
    });
  const orders = ctx.db.sql
    .prepare("SELECT id, sku, payment_id, status, hours_total, hours_used, created_at FROM orders WHERE account_id = ? ORDER BY created_at DESC")
    .all(accountId)
    .map(r => {
      const row = r as Record<string, string | number | null>;
      return {
        id: row.id,
        sku: row.sku,
        paymentId: row.payment_id,
        status: row.status,
        hoursTotal: Number(row.hours_total),
        hoursUsed: Number(row.hours_used),
        createdAt: row.created_at,
      };
    });
  return { accountId, entitlements, credit: { usd: nanoToUsd(creditNano), nano: creditNano.toString() }, payments, orders };
}

/** How often a billing gateway that failed to start (facilitator unreachable) is tried again. */
export const BILLING_RETRY_MS = 60_000;
/** How often settled receipts that are not yet in the ledger are recorded again. */
export const BILLING_REPLAY_MS = 5 * 60_000;

/** Settled SKU receipts in the billing receipts log that have no payments row. */
export function unrecordedReceipts(ctx: Pick<CloudContext, "config" | "db">): Array<{ id: string; sku: string; payer: string; txHash: string; createdAt: string }> {
  const path = billingReceiptsPath(ctx);
  if (!existsSync(path)) return [];
  const has = ctx.db.sql.prepare("SELECT 1 FROM payments WHERE payment_id = ?");
  return new ReceiptStore(path)
    .list()
    .filter(
      r =>
        r.status === "settled" &&
        r.txHash &&
        isSku(r.tool) &&
        r.payTo.toLowerCase() === ctx.config.revenue.payTo &&
        r.network === ctx.config.network &&
        !has.get(r.id),
    )
    .map(r => ({ id: r.id, sku: r.tool, payer: r.payer, txHash: r.txHash!, createdAt: r.createdAt }));
}

export function createBillingModule(opts: BillingGatewayOptions = {}): CloudModule {
  // Per service instance (tests run several in one process).
  const gateways = new WeakMap<CloudContext, RunningGateway>();
  return {
    routes(ctx) {
      const router = Router();
      const apiLimit = rateLimit(limitOptions({ perMinute: 120, key: byIp }));
      router.get("/v1/plans", apiLimit, ctx.auth.requireSession(), (req, res) => {
        res.json(plansView(ctx, { admin: ctx.config.adminPublicKeys.includes(req.cloud!.publicKey) }));
      });
      router.get("/v1/admin/billing/unrecorded", apiLimit, ctx.auth.requireAdmin(), (_req, res) => {
        res.json({ receipts: unrecordedReceipts(ctx) });
      });
      router.get("/v1/account", apiLimit, ctx.auth.requireSession(), (req, res) => {
        res.json(accountView(ctx, req.cloud!.accountId));
      });

      const proxy = createProxyHandler({
        host: ctx.config.hosted.tenantHost,
        maxBodyBytes: 1024 * 1024,
        timeoutMs: PAY_PROXY_TIMEOUT_MS,
        resolve: req => {
          const gateway = gateways.get(ctx);
          return gateway && PAY_PATH.test(req.url) ? { port: gateway.port, path: req.url } : undefined;
        },
      });
      const session = ctx.auth.requireSession();
      router.use(
        BILLING_BASE_PATH,
        rateLimit(limitOptions({ perMinute: 300, key: byIp })),
        (req: Request, res: Response, next: NextFunction) => (ctx.config.billing.requireSession ? session(req, res, next) : next()),
        (req: Request, res: Response) => {
          if (!gateways.has(ctx)) {
            sendError(res, 503, "billing_unavailable", "billing is not available right now; nothing was charged");
            return;
          }
          // The CasCet session token never reaches the gateway (it would only risk ending up in a log).
          delete req.headers.authorization;
          proxy(req, res);
        },
      );
      return router;
    },
    async start(ctx) {
      let closed = false;
      let timer: NodeJS.Timeout | undefined;
      const attemptStart = async (): Promise<void> => {
        try {
          const gateway = await startBillingGateway(ctx, opts);
          if (closed) {
            await gateway.close();
            return;
          }
          gateways.set(ctx, gateway);
          ctx.log.info(`billing gateway on ${ctx.config.hosted.tenantHost}:${gateway.port} (${ctx.config.network}, sales ${ctx.config.billing.salesOpen ? "open" : "closed"})`);
        } catch (err) {
          if (closed) return;
          ctx.log.error(`billing gateway did not start (retry in ${BILLING_RETRY_MS / 1000} s): ${logSafe(err)}`);
          timer = setTimeout(() => void attemptStart(), BILLING_RETRY_MS);
          timer.unref();
        }
      };
      await attemptStart();
      // A payment that settled but failed to record (e.g. the database was busy) is retried, not left until a restart.
      const replayTimer = setInterval(() => {
        try {
          replayBillingReceipts(ctx);
        } catch (err) {
          ctx.log.error(`billing: replaying receipts failed: ${logSafe(err)}`);
        }
      }, BILLING_REPLAY_MS);
      replayTimer.unref();
      return {
        close: async () => {
          closed = true;
          clearInterval(replayTimer);
          if (timer) clearTimeout(timer);
          const gateway = gateways.get(ctx);
          gateways.delete(ctx);
          await gateway?.close();
        },
      };
    },
  };
}

export const module: CloudModule = createBillingModule();
