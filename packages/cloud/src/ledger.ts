import { createHash, randomBytes } from "node:crypto";
import { canonicalJson } from "@cascet/client";
import type { PaymentReceipt } from "@cascet/core";
import casperSdk from "casper-js-sdk";
import { CATALOG, type Product, type Sku } from "./catalog.js";
import type { CloudDb } from "./db.js";
import { usdToNano } from "./money.js";

/**
 * The money ledger (design §2.1-2.2): payments, entitlement periods, orders,
 * prepaid credit and usage fees. `ledger_entries` is append-only and
 * hash-chained; UNIQUE(kind, ref) makes every write idempotent.
 */

export type EntitlementState = "active" | "pilot" | "grace" | "paused" | "suspended" | "none";
export type Effect =
  | { kind: "subscription"; product: Product; endsAt: string }
  | { kind: "credit"; creditNano: string }
  | { kind: "order"; orderId: string; hours: number };

export interface RecordedPayment {
  paymentId: string;
  accountId: string;
  sku: Sku;
  txHash: string;
  effects: Effect[];
  created: boolean;
}

export interface Ledger {
  /** Find the account of an account hash ("00" + 64 hex), else create a pending one (public_key NULL). */
  accountForPayer(accountHash: string): string;
  /** Find the account of a public key, claim a pending one with its account hash, or create one. */
  accountForKey(publicKey: string): string;
  /** Throws unless status "settled" with a txHash; idempotent by receipt.id. */
  recordPayment(i: { receipt: PaymentReceipt; sku: Sku }): RecordedPayment;
  paymentById(paymentId: string): RecordedPayment | undefined;
  grantPeriod(i: { accountId: string; product: Product; source: "pilot" | "admin"; until: string; ref: string }): void;
  entitlementState(accountId: string, product: Product, now?: Date): { state: EntitlementState; endsAt?: string; source?: string };
  creditBalanceNano(accountId: string): bigint;
  /** false if this receipt was already charged. */
  chargeUsageFee(i: { accountId: string; receiptId: string; feeNano: bigint; refTxHash?: string }): boolean;
  recordRefund(i: { paymentId: string; txHash: string; note: string }): void;
  /** The hash chain, and every entitlements row against its latest chained 'entitlement' entry. */
  verifyChain(): { ok: true; entries: number; head?: { seq: number; entryHash: string } } | { ok: false; badSeq: number; reason?: string };
}

export interface LedgerOptions {
  graceDays: number;
  suspendDays: number;
  now?: () => Date;
}

export const GENESIS_HASH = "0".repeat(64);
const DAY_MS = 86_400_000;

type EntryKind = "payment" | "credit_topup" | "usage_fee" | "refund" | "adjustment" | "entitlement";

interface EntitlementRow {
  id: number;
  account_id: string;
  product: Product;
  source: string;
  starts_at: string;
  ends_at: string;
  ref: string;
}

/** The chained facts of an entitlement period (the note of an 'entitlement' entry). */
function entitlementNote(row: Pick<EntitlementRow, "ref" | "product" | "source" | "starts_at" | "ends_at">): string {
  return canonicalJson({ ref: row.ref, product: row.product, source: row.source, startsAt: row.starts_at, endsAt: row.ends_at });
}

interface EntryInput {
  account_id: string | null;
  kind: EntryKind;
  ref: string;
  sku?: string | null;
  network?: string | null;
  asset?: string | null;
  amount_raw?: string;
  usd_nano?: bigint;
  credit_delta_nano?: bigint;
  tx_hash?: string | null;
  ref_tx_hash?: string | null;
  note?: string | null;
}

/** The hashed fields of an entry, as strings or null (integers in decimal). */
function hashedFields(e: Record<string, unknown>): Record<string, string | null> {
  const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    created_at: str(e.created_at),
    account_id: str(e.account_id),
    kind: str(e.kind),
    ref: str(e.ref),
    sku: str(e.sku),
    network: str(e.network),
    asset: str(e.asset),
    amount_raw: str(e.amount_raw ?? "0"),
    usd_nano: str(e.usd_nano ?? 0),
    credit_delta_nano: str(e.credit_delta_nano ?? 0),
    tx_hash: str(e.tx_hash),
    ref_tx_hash: str(e.ref_tx_hash),
    note: str(e.note),
  };
}

export function entryHash(prevHash: string, fields: Record<string, unknown>): string {
  return createHash("sha256").update(`${prevHash}\n${canonicalJson(hashedFields(fields))}`).digest("hex");
}

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function accountHashOfKey(publicKey: string): string {
  return `00${casperSdk.PublicKey.fromHex(publicKey.toLowerCase()).accountHash().toHex().toLowerCase()}`;
}

function normalizeAccountHash(value: string): string {
  const v = value.trim().toLowerCase().replace(/^account-hash-/, "00");
  if (!/^00[0-9a-f]{64}$/.test(v)) throw new Error(`not an account address: ${JSON.stringify(value.slice(0, 80))}`);
  return v;
}

export function createLedger(db: CloudDb, opts: LedgerOptions): Ledger {
  const sql = db.sql;
  const now = opts.now ?? (() => new Date());

  /** Append one entry unless (kind, ref) exists; returns whether it was written. Call inside db.tx. */
  function append(input: EntryInput): boolean {
    return db.tx(() => {
      const exists = sql.prepare("SELECT seq FROM ledger_entries WHERE kind = ? AND ref = ?").get(input.kind, input.ref);
      if (exists) return false;
      const last = sql.prepare("SELECT entry_hash FROM ledger_entries ORDER BY seq DESC LIMIT 1").get() as { entry_hash: string } | undefined;
      const prev = last?.entry_hash ?? GENESIS_HASH;
      const row = {
        created_at: now().toISOString(),
        account_id: input.account_id,
        kind: input.kind,
        ref: input.ref,
        sku: input.sku ?? null,
        network: input.network ?? null,
        asset: input.asset ?? null,
        amount_raw: input.amount_raw ?? "0",
        usd_nano: input.usd_nano ?? 0n,
        credit_delta_nano: input.credit_delta_nano ?? 0n,
        tx_hash: input.tx_hash ?? null,
        ref_tx_hash: input.ref_tx_hash ?? null,
        note: input.note ?? null,
      };
      const hash = entryHash(prev, row);
      sql
        .prepare(
          `INSERT INTO ledger_entries(created_at, account_id, kind, ref, sku, network, asset, amount_raw, usd_nano, credit_delta_nano,
             tx_hash, ref_tx_hash, note, prev_hash, entry_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          row.created_at,
          row.account_id,
          row.kind,
          row.ref,
          row.sku,
          row.network,
          row.asset,
          row.amount_raw,
          row.usd_nano,
          row.credit_delta_nano,
          row.tx_hash,
          row.ref_tx_hash,
          row.note,
          prev,
          hash,
        );
      return true;
    });
  }

  function createAccount(accountHash: string, publicKey: string | null): string {
    const id = newId("acc");
    const at = now().toISOString();
    sql.prepare("INSERT INTO accounts(id, created_at) VALUES (?, ?)").run(id, at);
    sql.prepare("INSERT INTO account_keys(account_hash, public_key, account_id, added_at) VALUES (?, ?, ?, ?)").run(accountHash, publicKey, id, at);
    return id;
  }

  /**
   * Every write to `entitlements` goes through these two, inside the caller's
   * transaction, and appends an 'entitlement' entry with the new period, so an
   * UPDATE made outside this code shows up in verifyChain.
   */
  function chainEntitlement(row: EntitlementRow): void {
    append({ account_id: row.account_id, kind: "entitlement", ref: `${row.ref}#${newId("e")}`, note: entitlementNote(row) });
  }

  function insertEntitlement(i: { accountId: string; product: Product; source: string; startsAt: string; endsAt: string; ref: string }): boolean {
    return db.tx(() => {
      const out = sql
        .prepare(
          "INSERT INTO entitlements(account_id, product, source, starts_at, ends_at, ref, created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(ref) DO NOTHING",
        )
        .run(i.accountId, i.product, i.source, i.startsAt, i.endsAt, i.ref, now().toISOString());
      if (Number(out.changes) !== 1) return false;
      chainEntitlement(sql.prepare("SELECT * FROM entitlements WHERE ref = ?").get(i.ref) as unknown as EntitlementRow);
      return true;
    });
  }

  function setPeriod(id: number, startsMs: number, endsMs: number): void {
    sql.prepare("UPDATE entitlements SET starts_at = ?, ends_at = ? WHERE id = ?").run(new Date(startsMs).toISOString(), new Date(endsMs).toISOString(), id);
    chainEntitlement(sql.prepare("SELECT * FROM entitlements WHERE id = ?").get(id) as unknown as EntitlementRow);
  }

  /** Paid periods of an account and product that have not ended, in order. */
  function openPaidRows(accountId: string, product: Product, afterIso: string): EntitlementRow[] {
    return sql
      .prepare("SELECT * FROM entitlements WHERE account_id = ? AND product = ? AND source = 'paid' AND ends_at > ? ORDER BY starts_at, id")
      .all(accountId, product, afterIso) as unknown as EntitlementRow[];
  }

  function currentEnd(accountId: string, product: Product): string | undefined {
    const row = sql.prepare("SELECT MAX(ends_at) AS end FROM entitlements WHERE account_id = ? AND product = ?").get(accountId, product) as
      | { end: string | null }
      | undefined;
    return row?.end ?? undefined;
  }

  const ledger: Ledger = {
    accountForPayer(accountHash) {
      const hash = normalizeAccountHash(accountHash);
      return db.tx(() => {
        const row = sql.prepare("SELECT account_id FROM account_keys WHERE account_hash = ?").get(hash) as { account_id: string } | undefined;
        return row?.account_id ?? createAccount(hash, null);
      });
    },

    accountForKey(publicKey) {
      const key = publicKey.trim().toLowerCase();
      const hash = accountHashOfKey(key);
      return db.tx(() => {
        const row = sql.prepare("SELECT account_id, public_key FROM account_keys WHERE account_hash = ?").get(hash) as
          | { account_id: string; public_key: string | null }
          | undefined;
        if (!row) return createAccount(hash, key);
        if (row.public_key === null) sql.prepare("UPDATE account_keys SET public_key = ? WHERE account_hash = ?").run(key, hash);
        return row.account_id;
      });
    },

    recordPayment({ receipt, sku }) {
      if (receipt.status !== "settled" || !receipt.txHash) throw new Error(`receipt ${receipt.id} is not settled with a tx hash; nothing is granted`);
      if (!receipt.priceUsd) throw new Error(`receipt ${receipt.id} has no priceUsd`);
      const entry = CATALOG[sku];
      if (!entry) throw new Error(`unknown SKU ${String(sku)}`);
      const txHash = receipt.txHash;
      const priceUsd = receipt.priceUsd;
      const created = db.tx(() => {
        if (sql.prepare("SELECT payment_id FROM payments WHERE payment_id = ?").get(receipt.id)) return false;
        const accountId = ledger.accountForPayer(receipt.payer);
        const usdNano = usdToNano(priceUsd);
        const at = now();
        sql
          .prepare(
            `INSERT INTO payments(payment_id, account_id, sku, network, payer, pay_to, asset, amount_raw, price_usd, usd_nano, tx_hash, nonce,
               settled_at, receipt_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .run(
            receipt.id,
            accountId,
            sku,
            receipt.network,
            receipt.payer,
            receipt.payTo,
            receipt.asset,
            receipt.amountRaw,
            priceUsd,
            usdNano,
            txHash,
            receipt.nonce ?? "",
            receipt.createdAt ?? at.toISOString(),
            JSON.stringify(receipt),
          );
        append({
          account_id: accountId,
          kind: "payment",
          ref: receipt.id,
          sku,
          network: receipt.network,
          asset: receipt.asset,
          amount_raw: receipt.amountRaw,
          usd_nano: usdNano,
          tx_hash: txHash,
        });
        if (entry.kind === "credit") {
          append({
            account_id: accountId,
            kind: "credit_topup",
            ref: receipt.id,
            sku,
            network: receipt.network,
            asset: receipt.asset,
            usd_nano: usdNano,
            credit_delta_nano: usdNano,
            tx_hash: txHash,
          });
        }
        if (entry.kind === "subscription" && entry.product && entry.days) {
          const end = currentEnd(accountId, entry.product);
          const startMs = Math.max(at.getTime(), end ? Date.parse(end) : 0);
          const startsAt = new Date(startMs).toISOString();
          const endsAt = new Date(startMs + entry.days * DAY_MS).toISOString();
          insertEntitlement({ accountId, product: entry.product, source: "paid", startsAt, endsAt, ref: receipt.id });
        }
        if (entry.orderHours !== undefined) {
          sql
            .prepare(
              "INSERT INTO orders(id, account_id, sku, payment_id, status, hours_total, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            )
            .run(newId("ord"), accountId, sku, receipt.id, "awaiting_intake", entry.orderHours, at.toISOString(), at.toISOString());
        }
        return true;
      });
      const recorded = ledger.paymentById(receipt.id);
      if (!recorded) throw new Error(`payment ${receipt.id} was not recorded`);
      return { ...recorded, created };
    },

    paymentById(paymentId) {
      const row = sql.prepare("SELECT account_id, sku, tx_hash FROM payments WHERE payment_id = ?").get(paymentId) as
        | { account_id: string; sku: Sku; tx_hash: string }
        | undefined;
      if (!row) return undefined;
      const effects: Effect[] = [];
      const ent = sql.prepare("SELECT product, ends_at FROM entitlements WHERE ref = ?").get(paymentId) as
        | { product: Product; ends_at: string }
        | undefined;
      if (ent) effects.push({ kind: "subscription", product: ent.product, endsAt: ent.ends_at });
      const credit = sql.prepare("SELECT credit_delta_nano FROM ledger_entries WHERE kind = 'credit_topup' AND ref = ?").get(paymentId) as
        | { credit_delta_nano: number | bigint }
        | undefined;
      if (credit) effects.push({ kind: "credit", creditNano: String(credit.credit_delta_nano) });
      const order = sql.prepare("SELECT id, hours_total FROM orders WHERE payment_id = ?").get(paymentId) as
        | { id: string; hours_total: number }
        | undefined;
      if (order) effects.push({ kind: "order", orderId: order.id, hours: Number(order.hours_total) });
      return { paymentId, accountId: row.account_id, sku: row.sku, txHash: row.tx_hash, effects, created: false };
    },

    grantPeriod({ accountId, product, source, until, ref }) {
      if (!Number.isFinite(Date.parse(until))) throw new Error("until must be an ISO date");
      const at = now();
      const untilMs = Date.parse(until);
      db.tx(() => {
        const created = insertEntitlement({ accountId, product, source, startsAt: at.toISOString(), endsAt: new Date(untilMs).toISOString(), ref });
        if (!created || source !== "pilot") return;
        // The pilot is free: a paid period it overlaps moves to after the pilot, keeping
        // the days not used yet, so nobody pays for pilot days.
        let cursor = untilMs;
        for (const row of openPaidRows(accountId, product, at.toISOString())) {
          const startMs = Date.parse(row.starts_at);
          const endMs = Date.parse(row.ends_at);
          if (startMs >= cursor) {
            cursor = Math.max(cursor, endMs);
            continue;
          }
          const remaining = endMs - Math.max(startMs, at.getTime());
          setPeriod(row.id, cursor, cursor + remaining);
          cursor += remaining;
        }
      });
    },

    entitlementState(accountId, product, at = now()) {
      const nowIso = at.toISOString();
      const rows = sql
        .prepare("SELECT id, source, starts_at, ends_at FROM entitlements WHERE account_id = ? AND product = ? AND starts_at <= ? ORDER BY id")
        .all(accountId, product, nowIso) as Array<{ id: number; source: string; starts_at: string; ends_at: string }>;
      if (rows.length === 0) return { state: "none" };
      const endMs = Math.max(...rows.map(r => Date.parse(r.ends_at)));
      // Paid periods queued after the current one extend it.
      const future = sql
        .prepare("SELECT MAX(ends_at) AS end FROM entitlements WHERE account_id = ? AND product = ? AND starts_at > ?")
        .get(accountId, product, nowIso) as { end: string | null } | undefined;
      const endsAt = new Date(Math.max(endMs, future?.end && at.getTime() < endMs ? Date.parse(future.end) : 0)).toISOString();
      const nowMs = at.getTime();
      if (nowMs < endMs) {
        const covering = rows.filter(r => Date.parse(r.starts_at) <= nowMs && nowMs < Date.parse(r.ends_at));
        const newest = covering[covering.length - 1];
        const source = newest?.source ?? "paid";
        return { state: source === "pilot" ? "pilot" : "active", endsAt, source };
      }
      const last = rows.reduce((a, b) => (Date.parse(b.ends_at) >= Date.parse(a.ends_at) ? b : a));
      const since = nowMs - endMs;
      if (since < opts.graceDays * DAY_MS) return { state: "grace", endsAt, source: last.source };
      if (since < opts.suspendDays * DAY_MS) return { state: "paused", endsAt, source: last.source };
      return { state: "suspended", endsAt, source: last.source };
    },

    creditBalanceNano(accountId) {
      const stmt = sql.prepare("SELECT COALESCE(SUM(credit_delta_nano), 0) AS total FROM ledger_entries WHERE account_id = ?");
      stmt.setReadBigInts(true);
      const row = stmt.get(accountId) as { total: bigint } | undefined;
      return BigInt(row?.total ?? 0n);
    },

    chargeUsageFee({ accountId, receiptId, feeNano, refTxHash }) {
      if (feeNano <= 0n) throw new Error("a usage fee must be positive");
      return append({
        account_id: accountId,
        kind: "usage_fee",
        ref: receiptId,
        usd_nano: feeNano,
        credit_delta_nano: -feeNano,
        ref_tx_hash: refTxHash ?? null,
      });
    },

    recordRefund({ paymentId, txHash, note }) {
      db.tx(() => {
        const payment = sql.prepare("SELECT account_id, sku, network, asset, amount_raw, usd_nano FROM payments WHERE payment_id = ?").get(paymentId) as
          | { account_id: string; sku: string; network: string; asset: string; amount_raw: string; usd_nano: number | bigint }
          | undefined;
        if (!payment) throw new Error(`unknown payment ${paymentId}`);
        const credit = sql.prepare("SELECT credit_delta_nano FROM ledger_entries WHERE kind = 'credit_topup' AND ref = ?").get(paymentId) as
          | { credit_delta_nano: number | bigint }
          | undefined;
        // A refunded subscription ends now (or never starts), and the periods queued after it move up.
        const ent = sql.prepare("SELECT * FROM entitlements WHERE ref = ?").get(paymentId) as unknown as EntitlementRow | undefined;
        if (ent) {
          const nowMs = now().getTime();
          const startMs = Date.parse(ent.starts_at);
          const endMs = Date.parse(ent.ends_at);
          let removed = 0;
          if (startMs >= nowMs) {
            removed = endMs - startMs;
            setPeriod(ent.id, startMs, startMs);
          } else if (endMs > nowMs) {
            removed = endMs - nowMs;
            setPeriod(ent.id, startMs, nowMs);
          }
          if (removed > 0) {
            const later = (openPaidRows(ent.account_id, ent.product, new Date(nowMs).toISOString()) as EntitlementRow[]).filter(
              r => r.id !== ent.id && Date.parse(r.starts_at) >= endMs,
            );
            for (const r of later) setPeriod(r.id, Date.parse(r.starts_at) - removed, Date.parse(r.ends_at) - removed);
          }
        }
        append({
          account_id: payment.account_id,
          kind: "refund",
          ref: `refund:${paymentId}`,
          sku: payment.sku,
          network: payment.network,
          asset: payment.asset,
          amount_raw: payment.amount_raw,
          usd_nano: BigInt(payment.usd_nano),
          credit_delta_nano: credit ? -BigInt(credit.credit_delta_nano) : 0n,
          tx_hash: txHash,
          ref_tx_hash: null,
          note,
        });
      });
    },

    verifyChain() {
      const stmt = sql.prepare("SELECT * FROM ledger_entries ORDER BY seq");
      stmt.setReadBigInts(true);
      let prev = GENESIS_HASH;
      let count = 0;
      let lastSeq = 0;
      /** entitlement ref → its latest chained period (account + note). */
      const chained = new Map<string, string>();
      for (const row of stmt.iterate() as Iterable<Record<string, unknown>>) {
        const seq = Number(row.seq);
        if (row.prev_hash !== prev || entryHash(prev, row) !== row.entry_hash) return { ok: false, badSeq: seq };
        prev = String(row.entry_hash);
        lastSeq = seq;
        count++;
        if (row.kind === "entitlement") {
          try {
            const note = JSON.parse(String(row.note)) as { ref?: unknown };
            chained.set(String(note.ref), `${String(row.account_id)}|${String(row.note)}`);
          } catch {
            return { ok: false, badSeq: seq, reason: "unreadable entitlement entry" };
          }
        }
      }
      const rows = sql.prepare("SELECT * FROM entitlements ORDER BY id").all() as unknown as EntitlementRow[];
      for (const row of rows) {
        if (chained.get(row.ref) !== `${row.account_id}|${entitlementNote(row)}`) {
          return { ok: false, badSeq: 0, reason: `entitlement ${row.ref} does not match its ledger entry (changed outside the ledger)` };
        }
        chained.delete(row.ref);
      }
      if (chained.size > 0) return { ok: false, badSeq: 0, reason: `entitlement ${[...chained.keys()][0]} is in the ledger but missing from entitlements` };
      return { ok: true, entries: count, ...(count > 0 ? { head: { seq: lastSeq, entryHash: prev } } : {}) };
    },
  };
  return ledger;
}
