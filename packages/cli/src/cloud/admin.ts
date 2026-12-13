import { checkArgs, CliError, type FlagKind, type ParsedArgs } from "../args.js";
import { cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS, login, type CloudEnv } from "./http.js";

/**
 * `cascet cloud admin ...`: the owner's tools. Admin routes need a key listed
 * in the server's adminPublicKeys and a session younger than 10 minutes, so
 * every admin command signs in again first (a fresh session, signed locally).
 */

export const ADMIN_USAGE = `usage: cascet cloud admin <command>
  orders [--status=<status>]
  order <orderId> [--status=<status>] [--hours-used=<n>] [--note=<text>]
  grant <publicKey|accountId> <hosted_gateway|team|support> --until=<ISO time> --reason=<text> [--source=pilot|admin]
  refund <paymentId> --tx=<refund transfer hash> --note=<text>
  accounts
  payments [--limit=<n>]
  unrecorded                    (settled billing receipts with no payment recorded yet)
  ledger-verify`;

const flagsWith = (extra: Record<string, FlagKind>) => ({ ...CLOUD_COMMON_FLAGS, ...extra });

function value(args: ParsedArgs, flag: string, required: boolean): string | undefined {
  const v = args.flags.get(flag);
  if ((v === undefined || v === "") && required) throw new CliError(`${flag}=<value> is required\n${ADMIN_USAGE}`);
  return v === "" ? undefined : v;
}

type Json = Record<string, any>;

export async function run(args: ParsedArgs): Promise<void> {
  const [action, ...rest] = args.positionals;
  const sub = (name: string, extra: Record<string, FlagKind>, positionals: number) =>
    checkArgs({ ...args, command: `cloud admin ${name}`, positionals: rest }, flagsWith(extra), positionals);
  let fresh: CloudEnv | undefined;
  const env = async (): Promise<CloudEnv> => {
    if (!fresh) {
      fresh = cloudEnv(args);
      await login(fresh, { force: true });
    }
    return fresh;
  };

  switch (action) {
    case "orders": {
      sub("orders", { "--status": "value" }, 0);
      const status = value(args, "--status", false);
      const { orders } = await cloudFetch<{ orders: Json[] }>(await env(), "GET", `/v1/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ""}`);
      if (orders.length === 0) console.log("no orders");
      for (const o of orders) {
        console.log(`${o.id}  ${o.sku}  ${o.status}  hours ${o.hoursUsed}/${o.hoursTotal}  account ${o.accountId}  payment ${o.paymentId ?? "-"}  ${o.createdAt}`);
        if (o.intake) console.log(`    intake: ${JSON.stringify(o.intake)}`);
        if (o.adminNote) console.log(`    note: ${o.adminNote}`);
      }
      return;
    }
    case "order": {
      sub("order", { "--status": "value", "--hours-used": "value", "--note": "value" }, 1);
      const id = rest[0];
      if (!id) throw new CliError(ADMIN_USAGE);
      const body: Json = {};
      const status = value(args, "--status", false);
      if (status) body.status = status;
      const hours = value(args, "--hours-used", false);
      if (hours !== undefined) {
        if (!/^\d{1,4}$/.test(hours)) throw new CliError("--hours-used must be a whole number");
        body.hoursUsed = Number(hours);
      }
      const note = value(args, "--note", false);
      if (note !== undefined) body.adminNote = note;
      if (Object.keys(body).length === 0) throw new CliError("give --status, --hours-used or --note");
      const { order } = await cloudFetch<{ order: Json }>(await env(), "POST", `/v1/admin/orders/${encodeURIComponent(id)}`, body);
      console.log(`✅ ${order.id}: ${order.status}, hours ${order.hoursUsed}/${order.hoursTotal}`);
      return;
    }
    case "grant": {
      sub("grant", { "--until": "value", "--reason": "value", "--source": "value" }, 2);
      const [who, product] = rest;
      if (!who || !product) throw new CliError(ADMIN_USAGE);
      const body: Json = {
        product,
        until: value(args, "--until", true),
        reason: value(args, "--reason", true),
        source: value(args, "--source", false) ?? "pilot",
      };
      if (who.startsWith("acc_")) body.accountId = who;
      else body.publicKey = who;
      const r = await cloudFetch<Json>(await env(), "POST", "/v1/admin/grants", body);
      console.log(`✅ ${r.source} grant: ${r.product} for ${r.accountId} until ${r.until} (now ${r.entitlement?.state ?? "?"})`);
      return;
    }
    case "refund": {
      sub("refund", { "--tx": "value", "--note": "value" }, 1);
      const paymentId = rest[0];
      if (!paymentId) throw new CliError(ADMIN_USAGE);
      const txHash = value(args, "--tx", true)!.trim().toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(txHash)) throw new CliError("--tx must be the 64-hex hash of the refund transfer you sent");
      const r = await cloudFetch<Json>(await env(), "POST", "/v1/admin/refunds", { paymentId, txHash, note: value(args, "--note", true) });
      console.log(`✅ refund recorded for ${r.paymentId} (tx ${r.txHash})${r.order ? `; order ${r.order} marked refunded` : ""}`);
      if (r.product) console.log(`   ${r.product} is now ${r.entitlement?.state ?? "?"}${r.entitlement?.endsAt ? ` (until ${r.entitlement.endsAt})` : ""}`);
      return;
    }
    case "accounts": {
      sub("accounts", {}, 0);
      const { accounts } = await cloudFetch<{ accounts: Json[] }>(await env(), "GET", "/v1/admin/accounts");
      if (accounts.length === 0) console.log("no accounts");
      for (const a of accounts) {
        const keys = (a.keys as Json[]).map(k => k.publicKey ?? `pending ${k.accountHash}`).join(", ");
        const ents = Object.entries(a.entitlements as Record<string, Json>)
          .filter(([, e]) => e.state !== "none")
          .map(([p, e]) => `${p}=${e.state}${e.endsAt ? ` until ${e.endsAt}` : ""}`)
          .join(" ");
        console.log(`${a.id}  ${keys}  credit ${a.creditUsd}${ents ? `  ${ents}` : ""}`);
      }
      return;
    }
    case "payments": {
      sub("payments", { "--limit": "value" }, 0);
      const limit = value(args, "--limit", false);
      if (limit !== undefined && !/^\d{1,4}$/.test(limit)) throw new CliError("--limit must be a whole number");
      const { payments } = await cloudFetch<{ payments: Json[] }>(await env(), "GET", `/v1/admin/payments${limit ? `?limit=${limit}` : ""}`);
      if (payments.length === 0) console.log("no payments");
      for (const p of payments) {
        console.log(
          `${p.paymentId}  ${p.sku}  ${p.priceUsd}  ${p.amountRaw} raw  ${p.network}  tx ${p.txHash}  ${p.settledAt}${p.refundTxHash ? `  REFUNDED tx ${p.refundTxHash}` : ""}`,
        );
      }
      return;
    }
    case "unrecorded": {
      sub("unrecorded", {}, 0);
      const { receipts } = await cloudFetch<{ receipts: Json[] }>(await env(), "GET", "/v1/admin/billing/unrecorded");
      if (receipts.length === 0) console.log("every settled billing receipt is recorded");
      for (const r of receipts) console.log(`${r.id}  ${r.sku}  payer ${r.payer}  tx ${r.txHash}  ${r.createdAt}`);
      return;
    }
    case "ledger-verify": {
      sub("ledger-verify", {}, 0);
      const r = await cloudFetch<Json>(await env(), "POST", "/v1/admin/ledger/verify", {});
      if (!r.ok) throw new CliError(`LEDGER BROKEN at seq ${r.badSeq}${r.reason ? `: ${r.reason}` : ""}`);
      console.log(`ledger ok: ${r.entries} entries`);
      return;
    }
    default:
      throw new CliError(ADMIN_USAGE);
  }
}
