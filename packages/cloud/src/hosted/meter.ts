import type { PaymentReceipt } from "@cascet/core";
import { ReceiptStore } from "@cascet/gateway";
import type { CloudContext } from "../context.js";
import { usdToNano } from "../money.js";

/**
 * The meter and the usage fee (design §7.7). Every receipt of a hosted gateway
 * is upserted into usage_events by receipt id; only settled receipts count.
 * When all four fee locks are on (ctx.flags.usageFeeLive) a receipt that is
 * settled and not yet charged costs the seller ONE fee from their prepaid
 * CasCet credit, in the same transaction that writes fee_nano. The buyer's
 * payment is never touched: it already went to the seller's payTo.
 */

type MeterCtx = Pick<CloudContext, "db" | "ledger" | "flags" | "config" | "log" | "now">;

function nanoOf(priceUsd: string | undefined): bigint {
  if (!priceUsd) return 0n;
  try {
    return usdToNano(priceUsd);
  } catch {
    return 0n;
  }
}

export function feePerCallNano(ctx: Pick<CloudContext, "config" | "flags">): bigint {
  if (!ctx.flags.usageFeeLive) return 0n;
  try {
    return BigInt(ctx.config.usageFee.perCallNanoUsd);
  } catch {
    return 0n;
  }
}

/** Record one receipt of gateway `gatewayId` (owned by `accountId`); idempotent. */
export function meterReceipt(ctx: MeterCtx, gatewayId: string, accountId: string, receipt: PaymentReceipt): void {
  const sql = ctx.db.sql;
  const at = ctx.now().toISOString();
  ctx.db.tx(() => {
    const prior = sql.prepare("SELECT status, fee_nano FROM usage_events WHERE receipt_id = ?").get(receipt.id) as
      | { status: string; fee_nano: number | bigint }
      | undefined;
    // A settled row stays settled (a later write only adds an anchor or a note).
    const status = prior?.status === "settled" ? "settled" : receipt.status;
    if (!prior) {
      sql
        .prepare(
          `INSERT INTO usage_events(receipt_id, gateway_id, tool, status, payer, amount_raw, asset, price_usd, usd_nano, tx_hash,
             created_at, updated_at, fee_nano) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)`,
        )
        .run(
          receipt.id,
          gatewayId,
          receipt.tool,
          status,
          receipt.payer,
          receipt.amountRaw,
          receipt.asset,
          receipt.priceUsd ?? "",
          nanoOf(receipt.priceUsd),
          receipt.txHash ?? null,
          Number.isFinite(Date.parse(receipt.createdAt)) ? new Date(receipt.createdAt).toISOString() : at,
          at,
        );
    } else {
      sql
        .prepare("UPDATE usage_events SET status = ?, tx_hash = COALESCE(?, tx_hash), updated_at = ? WHERE receipt_id = ?")
        .run(status, receipt.txHash ?? null, at, receipt.id);
    }
    // The fee is decided once, when a receipt first becomes settled: a call that settled while the fee
    // was off is never charged later (a replay after the fee is turned on must not bill old calls).
    if (status !== "settled" || prior?.status === "settled" || BigInt(prior?.fee_nano ?? 0) !== 0n) return;
    const fee = feePerCallNano(ctx);
    if (fee <= 0n) return;
    const charged = ctx.ledger.chargeUsageFee({ accountId, receiptId: receipt.id, feeNano: fee, refTxHash: receipt.txHash });
    if (charged) sql.prepare("UPDATE usage_events SET fee_nano = ? WHERE receipt_id = ?").run(fee, receipt.id);
  });
}

/** The gateway onReceipt hook for one tenant. */
export function createMeter(ctx: MeterCtx, gatewayId: string, accountId: string): (receipt: PaymentReceipt) => void {
  return receipt => meterReceipt(ctx, gatewayId, accountId, receipt);
}

/** Replay a tenant's receipts file through the meter (covers a crash between the write and the hook). */
export function replayReceipts(ctx: MeterCtx, gatewayId: string, accountId: string, receiptsPath: string): number {
  const receipts = new ReceiptStore(receiptsPath).list();
  for (const receipt of receipts) meterReceipt(ctx, gatewayId, accountId, receipt);
  return receipts.length;
}

/** Settled paid calls of a gateway since `since` (ISO). */
export function settledCountSince(ctx: Pick<CloudContext, "db">, gatewayId: string, since: string): number {
  const row = ctx.db.sql
    .prepare("SELECT COUNT(*) AS n FROM usage_events WHERE gateway_id = ? AND status = 'settled' AND created_at >= ?")
    .get(gatewayId, since) as { n: number };
  return Number(row.n);
}
