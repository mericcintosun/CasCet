import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { normalizePublicKey } from "../auth.js";
import { CATALOG, isSku, type Product } from "../catalog.js";
import { CloudHttpError, type CloudContext, type CloudModule } from "../context.js";
import { nanoToUsd } from "../money.js";
import { byAccount, byIp, limitOptions } from "../rate-limit.js";
import { IntakeError, parseIntake, refuseSecrets } from "./intake.js";

/**
 * Setup and support (design §9) plus the owner's admin routes (design §5):
 * orders and intake, order updates, pilot/admin grants, manual refunds,
 * read-only views and the ledger check. Every admin write goes to audit_log.
 */

export const ORDER_STATUSES = ["awaiting_intake", "intake_received", "in_progress", "delivered", "closed", "refunded"] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];
/** Statuses the owner may set by hand ("refunded" only comes from a refund). */
const ADMIN_SETTABLE: ReadonlySet<string> = new Set(["awaiting_intake", "intake_received", "in_progress", "delivered", "closed"]);
const PRODUCTS: ReadonlySet<string> = new Set(["hosted_gateway", "team", "support"]);
const PRODUCT_LIST: Product[] = ["hosted_gateway", "team", "support"];
const MAX_ADMIN_NOTE = 2000;
const MAX_REASON = 500;
const MAX_ADMIN_GRANT_DAYS = 366;
const DAY_MS = 86_400_000;

interface OrderRow {
  id: string;
  account_id: string;
  sku: string;
  payment_id: string | null;
  status: OrderStatus;
  hours_total: number;
  hours_used: number;
  intake_json: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

function bodyOf(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  if (body === undefined) return {};
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new CloudHttpError(400, "bad_request", "body must be a JSON object");
  return body as Record<string, unknown>;
}

function text(field: string, value: unknown, max: number, required: boolean): string | undefined {
  if (value === undefined || value === null) {
    if (required) throw new CloudHttpError(400, "bad_request", `${field} is required`);
    return undefined;
  }
  if (typeof value !== "string") throw new CloudHttpError(400, "bad_request", `${field} must be a string`);
  const trimmed = value.trim();
  if (required && trimmed === "") throw new CloudHttpError(400, "bad_request", `${field} is required`);
  if (trimmed.length > max) throw new CloudHttpError(400, "bad_request", `${field} is longer than ${max} characters`);
  try {
    refuseSecrets(field, trimmed);
  } catch (err) {
    if (err instanceof IntakeError) throw new CloudHttpError(400, err.code, err.message);
    throw err;
  }
  return trimmed;
}

function isoTime(field: string, value: unknown): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new CloudHttpError(400, "bad_request", `${field} must be an ISO-8601 time like 2027-03-31T23:59:59Z`);
  }
  return new Date(Date.parse(value));
}

function customerOrder(row: OrderRow) {
  return {
    id: row.id,
    sku: row.sku,
    status: row.status,
    hoursTotal: Number(row.hours_total),
    hoursUsed: Number(row.hours_used),
    intakeReceived: row.intake_json !== null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function adminOrder(row: OrderRow) {
  return {
    ...customerOrder(row),
    accountId: row.account_id,
    paymentId: row.payment_id,
    intake: row.intake_json === null ? null : (JSON.parse(row.intake_json) as unknown),
    adminNote: row.admin_note,
  };
}

export function supportRoutes(ctx: CloudContext): Router {
  const router = Router();
  const sql = ctx.db.sql;
  const session = ctx.auth.requireSession();
  const admin = ctx.auth.requireAdmin();
  // Per client IP before the session lookup, as in the other modules; customer
  // routes also per account after it (an attacker rotating IPs still has one account).
  const apiLimit = rateLimit(limitOptions({ perMinute: 120, key: byIp }));
  const accountLimit = rateLimit(limitOptions({ perMinute: 60, key: byAccount }));
  const actor = (req: Request) => `key:${req.cloud!.publicKey}`;
  const orderById = (id: string) => sql.prepare("SELECT * FROM orders WHERE id = ?").get(id) as OrderRow | undefined;

  // --- customer ---

  router.get("/v1/orders", apiLimit, session, accountLimit, (req, res) => {
    const rows = sql.prepare("SELECT * FROM orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 200").all(req.cloud!.accountId) as unknown as OrderRow[];
    res.json({ orders: rows.map(customerOrder) });
  });

  router.post("/v1/orders/:id/intake", apiLimit, session, accountLimit, (req, res) => {
    const order = orderById(String(req.params.id));
    // Another account's order looks the same as a missing one.
    if (!order || order.account_id !== req.cloud!.accountId) throw new CloudHttpError(404, "not_found", "no such order on this account");
    if (order.status !== "awaiting_intake" && order.status !== "intake_received") {
      throw new CloudHttpError(409, "bad_status", `order is ${order.status}; intake is closed`);
    }
    let intake;
    try {
      intake = parseIntake(req.body);
    } catch (err) {
      if (err instanceof IntakeError) throw new CloudHttpError(400, err.code, err.message);
      throw err;
    }
    const at = ctx.now().toISOString();
    sql
      .prepare("UPDATE orders SET intake_json = ?, status = 'intake_received', updated_at = ? WHERE id = ? AND status IN ('awaiting_intake','intake_received')")
      .run(JSON.stringify(intake), at, order.id);
    ctx.audit(actor(req), "order.intake", order.id, { links: intake.links.length, notesBytes: Buffer.byteLength(intake.notes) });
    res.json({ order: customerOrder(orderById(order.id)!) });
  });

  // --- admin ---

  router.get("/v1/admin/orders", apiLimit, admin, (req, res) => {
    const status = typeof req.query.status === "string" && req.query.status !== "" ? req.query.status : undefined;
    if (status !== undefined && !(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw new CloudHttpError(400, "bad_request", `status must be one of ${ORDER_STATUSES.join(", ")}`);
    }
    const rows = (
      status
        ? sql.prepare("SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 500").all(status)
        : sql.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 500").all()
    ) as unknown as OrderRow[];
    res.json({ orders: rows.map(adminOrder) });
  });

  router.post("/v1/admin/orders/:id", apiLimit, admin, (req, res) => {
    const order = orderById(String(req.params.id));
    if (!order) throw new CloudHttpError(404, "not_found", "no such order");
    const body = bodyOf(req);
    const unknown = Object.keys(body).filter(k => k !== "status" && k !== "hoursUsed" && k !== "adminNote");
    if (unknown.length > 0) throw new CloudHttpError(400, "bad_request", `unknown field ${unknown[0]!.slice(0, 40)}`);
    let status = order.status;
    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !ADMIN_SETTABLE.has(body.status)) {
        throw new CloudHttpError(400, "bad_request", `status must be one of ${[...ADMIN_SETTABLE].join(", ")} (refunds go through admin refund)`);
      }
      if (order.status === "refunded") throw new CloudHttpError(409, "bad_status", "this order was refunded");
      status = body.status as OrderStatus;
    }
    let hoursUsed = Number(order.hours_used);
    if (body.hoursUsed !== undefined) {
      if (typeof body.hoursUsed !== "number" || !Number.isInteger(body.hoursUsed) || body.hoursUsed < 0 || body.hoursUsed > 1000) {
        throw new CloudHttpError(400, "bad_request", "hoursUsed must be a whole number from 0 to 1000");
      }
      hoursUsed = body.hoursUsed;
    }
    const note = text("adminNote", body.adminNote, MAX_ADMIN_NOTE, false);
    const at = ctx.now().toISOString();
    sql
      .prepare("UPDATE orders SET status = ?, hours_used = ?, admin_note = COALESCE(?, admin_note), updated_at = ? WHERE id = ?")
      .run(status, hoursUsed, note ?? null, at, order.id);
    ctx.audit(actor(req), "admin.order.update", order.id, { from: order.status, status, hoursUsed, note: note !== undefined });
    res.json({ order: adminOrder(orderById(order.id)!) });
  });

  router.post("/v1/admin/grants", apiLimit, admin, (req, res) => {
    const body = bodyOf(req);
    const product = body.product;
    if (typeof product !== "string" || !PRODUCTS.has(product)) throw new CloudHttpError(400, "bad_request", "product must be hosted_gateway, team or support");
    const source = body.source === undefined ? "pilot" : body.source;
    if (source !== "pilot" && source !== "admin") throw new CloudHttpError(400, "bad_request", "source must be pilot or admin");
    const reason = text("reason", body.reason, MAX_REASON, true)!;
    const until = isoTime("until", body.until);
    const now = ctx.now();
    if (until.getTime() <= now.getTime()) throw new CloudHttpError(400, "bad_request", "until must be in the future");
    if (source === "pilot") {
      const pilotEnd = Date.parse(ctx.config.pilot.endsAt);
      if (until.getTime() > pilotEnd) throw new CloudHttpError(400, "past_pilot", `a pilot grant may not run past the pilot end ${ctx.config.pilot.endsAt}`);
    } else if (until.getTime() - now.getTime() > MAX_ADMIN_GRANT_DAYS * DAY_MS) {
      throw new CloudHttpError(400, "bad_request", `an admin grant may run at most ${MAX_ADMIN_GRANT_DAYS} days`);
    }
    let accountId: string;
    if (body.publicKey !== undefined && body.accountId !== undefined) throw new CloudHttpError(400, "bad_request", "give publicKey or accountId, not both");
    if (body.publicKey !== undefined) {
      accountId = ctx.ledger.accountForKey(normalizePublicKey(body.publicKey));
    } else if (typeof body.accountId === "string" && /^acc_[0-9a-f]{16}$/.test(body.accountId)) {
      if (!sql.prepare("SELECT id FROM accounts WHERE id = ?").get(body.accountId)) throw new CloudHttpError(404, "not_found", "no such account");
      accountId = body.accountId;
    } else {
      throw new CloudHttpError(400, "bad_request", "give publicKey (Casper public key) or accountId (acc_...)");
    }
    const ref = `admin:${randomUUID()}`;
    const untilIso = until.toISOString();
    ctx.db.tx(() => {
      ctx.ledger.grantPeriod({ accountId, product: product as Product, source, until: untilIso, ref });
      ctx.audit(actor(req), "admin.grant", accountId, { product, source, until: untilIso, reason, ref });
    });
    res.json({ accountId, product, source, until: untilIso, ref, entitlement: ctx.ledger.entitlementState(accountId, product as Product, ctx.now()) });
  });

  router.post("/v1/admin/refunds", apiLimit, admin, (req, res) => {
    const body = bodyOf(req);
    const paymentId = text("paymentId", body.paymentId, 100, true)!;
    const txHash = typeof body.txHash === "string" ? body.txHash.trim().toLowerCase() : "";
    // A tx hash is 64 hex: checked here, not by the secret filter.
    if (!/^[0-9a-f]{64}$/.test(txHash)) throw new CloudHttpError(400, "bad_request", "txHash must be the 64-hex hash of the refund transfer");
    const note = text("note", body.note, MAX_REASON, true)!;
    if (!sql.prepare("SELECT payment_id FROM payments WHERE payment_id = ?").get(paymentId)) throw new CloudHttpError(404, "not_found", "no such payment");
    const ref = `refund:${paymentId}`;
    const order = ctx.db.tx(() => {
      if (sql.prepare("SELECT seq FROM ledger_entries WHERE kind = 'refund' AND ref = ?").get(ref)) {
        throw new CloudHttpError(409, "already_refunded", "this payment already has a refund entry");
      }
      ctx.ledger.recordRefund({ paymentId, txHash, note });
      const linked = sql.prepare("SELECT id FROM orders WHERE payment_id = ?").get(paymentId) as { id: string } | undefined;
      if (linked) sql.prepare("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?").run(ctx.now().toISOString(), linked.id);
      ctx.audit(actor(req), "admin.refund", paymentId, { txHash, note, order: linked?.id ?? null });
      return linked?.id;
    });
    // A refunded subscription ends now; show where the account stands after it.
    const paid = sql.prepare("SELECT account_id, sku FROM payments WHERE payment_id = ?").get(paymentId) as { account_id: string; sku: string };
    const product = isSku(paid.sku) ? CATALOG[paid.sku].product : undefined;
    res.json({
      paymentId,
      txHash,
      refunded: true,
      order: order ?? null,
      ...(product ? { product, entitlement: ctx.ledger.entitlementState(paid.account_id, product, ctx.now()) } : {}),
    });
  });

  router.get("/v1/admin/accounts", apiLimit, admin, (_req, res) => {
    const accounts = sql.prepare("SELECT id, created_at, label FROM accounts ORDER BY created_at DESC LIMIT 500").all() as Array<{
      id: string;
      created_at: string;
      label: string | null;
    }>;
    const keys = sql.prepare("SELECT account_hash, public_key FROM account_keys WHERE account_id = ?");
    const now = ctx.now();
    res.json({
      accounts: accounts.map(a => ({
        id: a.id,
        createdAt: a.created_at,
        label: a.label,
        keys: (keys.all(a.id) as Array<{ account_hash: string; public_key: string | null }>).map(k => ({ accountHash: k.account_hash, publicKey: k.public_key })),
        entitlements: Object.fromEntries(PRODUCT_LIST.map(p => [p, ctx.ledger.entitlementState(a.id, p, now)])),
        creditUsd: nanoToUsd(ctx.ledger.creditBalanceNano(a.id)),
      })),
    });
  });

  router.get("/v1/admin/payments", apiLimit, admin, (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 1000);
    const rows = sql
      .prepare(
        `SELECT p.payment_id, p.account_id, p.sku, p.network, p.payer, p.pay_to, p.asset, p.amount_raw, p.price_usd, p.tx_hash, p.settled_at,
           r.tx_hash AS refund_tx
         FROM payments p LEFT JOIN ledger_entries r ON r.kind = 'refund' AND r.ref = 'refund:' || p.payment_id
         ORDER BY p.settled_at DESC LIMIT ?`,
      )
      .all(limit) as Array<Record<string, string | null>>;
    res.json({
      payments: rows.map(r => ({
        paymentId: r.payment_id,
        accountId: r.account_id,
        sku: r.sku,
        network: r.network,
        payer: r.payer,
        payTo: r.pay_to,
        asset: r.asset,
        amountRaw: r.amount_raw,
        priceUsd: r.price_usd,
        txHash: r.tx_hash,
        settledAt: r.settled_at,
        refundTxHash: r.refund_tx ?? null,
      })),
    });
  });

  router.post("/v1/admin/ledger/verify", apiLimit, admin, (req, res) => {
    const result = ctx.ledger.verifyChain();
    ctx.audit(actor(req), "admin.ledger.verify", undefined, result);
    res.json(result);
  });

  return router;
}

export const module: CloudModule = { routes: supportRoutes };
