import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CATALOG, SKUS, type Sku } from "../catalog.js";
import type { CloudContext } from "../context.js";

/**
 * The billing MCP server (design §6 step 5): one argument-less paid tool per SKU
 * plus the free tool `catalog`. It runs in this process; the billing gateway
 * reaches it over an in-memory transport pair.
 *
 * A SKU tool grants nothing itself: the grant was written from the settled
 * receipt (onReceipt) before the tool runs. The tool only reports it, found
 * through `_meta.cascet.paymentId`. Tool arguments never choose the account.
 */

export const CATALOG_TOOL = "catalog";

function text(value: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], ...(isError ? { isError } : {}) };
}

/** The catalog without prices: SKU, kind, title and effect. */
export function catalogView(): Array<Record<string, unknown>> {
  return SKUS.map(sku => {
    const e = CATALOG[sku];
    return {
      sku,
      kind: e.kind,
      title: e.title,
      ...(e.product ? { product: e.product, days: e.days } : {}),
      ...(e.orderHours !== undefined ? { orderHours: e.orderHours } : {}),
    };
  });
}

function paymentIdOf(meta: unknown): string | undefined {
  const cascet = (meta as { cascet?: { paymentId?: unknown } } | undefined)?.cascet;
  return typeof cascet?.paymentId === "string" ? cascet.paymentId : undefined;
}

export function skuResult(ctx: Pick<CloudContext, "ledger">, sku: Sku, meta: unknown): CallToolResult {
  const paymentId = paymentIdOf(meta);
  const recorded = paymentId ? ctx.ledger.paymentById(paymentId) : undefined;
  if (!recorded || recorded.sku !== sku) {
    return text("payment recorded later; check `cascet cloud status` (do not pay again)", true);
  }
  return text({ paymentId: recorded.paymentId, sku: recorded.sku, effects: recorded.effects, txHash: recorded.txHash });
}

/** A fresh server + linked transport pair; returns the client side for the gateway. */
export async function createBillingUpstream(ctx: Pick<CloudContext, "ledger">): Promise<Transport> {
  const server = new McpServer({ name: "cascet-billing", version: "1.0.0" });
  for (const sku of SKUS) {
    server.registerTool(sku, { description: CATALOG[sku].title }, async extra => skuResult(ctx, sku, extra._meta));
  }
  server.registerTool(CATALOG_TOOL, { description: "What CasCet Cloud sells (SKUs and their effects)" }, async () =>
    text({ items: catalogView() }),
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  return clientSide;
}
