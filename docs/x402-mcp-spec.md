# Paid MCP over x402 — a cascade-aware extension

**Status:** Draft proposal · **Author:** CasCet · **Version:** 0.1

> **Status of CasCet's implementation (2026-12-11).** CasCet's gateway and
> client implement Layers 1, 2 and 4 and the header part of Layer 3.
> `CascadeController`, the optional on-chain budget controller in Layer 3, is a
> July 2026 demo deployment: the gateway does not call it, it is not in the
> payment path, and it is not audited.

This document proposes a small, backwards-compatible convention for turning
[Model Context Protocol](https://modelcontextprotocol.io) (MCP) servers into
**paid** services that autonomous agents can discover, price, and buy from —
and, crucially, that can **compose**: a paid tool that itself buys from other
paid tools, with every hop attributable on-chain.

It is written against Casper's native [x402](https://www.casper.network/ai)
facilitator, but the conventions are transport- and chain-agnostic. CasCet
implements the parts listed in the status note above; the goal here is to
describe the convention precisely enough that other MCP servers and agent
runtimes can interoperate without depending on CasCet's code.

> **Transport note.** x402 v2 now defines a dedicated MCP transport, in which an
> unpaid call returns a JSON-RPC result carrying the payment requirements and
> the payment travels in `params._meta["x402/payment"]`. CasCet currently uses
> x402's HTTP transport on the MCP endpoint (Layer 2 below), so a client built
> only for the x402 MCP transport cannot pay a CasCet gateway. CasCet does not
> support that transport yet, and it is not scheduled (see the
> [roadmap](architecture.md#roadmap)).

## Why

MCP standardized *how agents call tools*. It says nothing about *paying for
them*, so almost every MCP server is free. x402 standardized *paying for an HTTP
request*, but treats each paid endpoint as an isolated vending machine.

Real agent work is neither. A "portfolio analysis" tool internally needs a
"price feed" tool and an "RWA data" tool — each a paid service in its own right.
Today nobody settles those **payment chains**, and no convention lets an agent
see a tool's price *before* it commits to calling it. This proposal fills both
gaps with three layers:

1. **Price advertisement** — a tool states its price in `tools/list`.
2. **Payment** — a `tools/call` is settled with standard x402.
3. **Cascade attribution** — nested paid calls are linked parent→child so a
   whole call tree is one auditable, budget-bounded economic unit.

## Terminology

- **Gateway** — an HTTP endpoint that fronts an MCP server and enforces payment.
- **Buyer** — an agent (or another gateway) that calls a paid tool.
- **Payment id** — a gateway-minted UUID identifying one settled `tools/call`.
- **Cascade** — a tree of paid calls rooted at a buyer's top-level request.

## Layer 1 — Price advertisement (`tools/list`)

A paid gateway MUST annotate each payable tool in its `tools/list` result with a
`_meta.cascet` object. `_meta` is MCP's standard extension slot, so unaware
clients ignore it and keep working.

```jsonc
{
  "name": "get_rwa_price",
  "description": "Price of a tokenized real-world asset (gold / treasuries).",
  "inputSchema": { "type": "object", "properties": { "asset": { "enum": ["gold", "treasury"] } } },
  "_meta": {
    "cascet": {
      "priceUsd": "$0.02",   // human-readable list price; omitted ⇒ free
      "network": "casper:casper-test"  // CAIP-2 chain the payment settles on
    }
  }
}
```

- `priceUsd` is a display price. The **authoritative** amount (asset units) is in
  the x402 challenge (Layer 2) and the Bazaar catalog (Layer 4).
- A tool with no `_meta.cascet.priceUsd` is free.
- Prices are per successful call. A tool that fails upstream MUST NOT be charged,
  unless it is a settle-before-execute tool (Layer 2), which is paid before it
  runs.

This one field is what makes agents *economically autonomous*: they can rank
tools by price and stay within a budget **before** spending anything.

## Layer 2 — Payment (`tools/call`)

`tools/call` on a payable tool follows the standard x402 handshake, unchanged:

1. Buyer sends `tools/call`. Gateway replies `402` with a `PAYMENT-REQUIRED`
   challenge (scheme `exact`, an `amount` in CEP-18 asset units, `payTo`,
   `network`).
2. Buyer signs an [EIP-3009-style](https://eips.ethereum.org/EIPS/eip-3009)
   `transfer_with_authorization` (via `casper-eip-712`) and retries with
   `PAYMENT-SIGNATURE`.
3. Gateway verifies the authorization with the x402 facilitator, runs the
   upstream tool, and settles through the facilitator only if the tool
   succeeded, then returns the MCP result, so a failed call is not charged.
   A gateway MAY mark tools that are expensive, have side effects, or buy
   from other paid tools (cascades) as settle-before-execute: such a tool is
   settled first and runs only after settlement succeeds, and a failure after
   that is not refunded. Without that mark, an
   authorization that verifies but then fails to settle gets the call for
   free, and a cascading tool would already have paid its own suppliers.

On success the gateway MUST return the response header:

```
x-cascet-payment-id: <uuid>
```

`payTo` MUST be the payee's serialized **account-hash Key** (`00` + 32-byte
hash), not a public key — the authorization signs `to` as this 33-byte value and
the on-chain digest is computed over it. Passing an ed25519 public key (`01` +
32 bytes) verifies structurally but settles to an account nobody controls; this
is the single most common integration bug. CasCet's config validation therefore
rejects public keys, and `cascet account-hash <public-key>` prints the correct
`00…` value. A contract package payee would be the serialized hash Key (`01` +
32-byte package hash), but `@make-software/casper-x402` 1.0.0 settles every
`payTo` as an account hash, so contract payees only work with a settlement stack
that keeps the key tag.

## Layer 3 — Cascade attribution

When a paid tool, while serving a call, buys from a downstream paid tool, the
downstream buyer (the gateway acting as a client) MUST forward:

```
x-cascet-parent-id: <payment id of the inbound call it is serving>
```

The downstream gateway records that `parentId` on the child receipt. The result
is a tree: one root payment id, N children each pointing at their parent. Any
observer can reconstruct the full economic graph of a single agent request —
who got paid, for what, and on whose behalf.

```
agent ──pay──▶ analyze_portfolio            (root: id=R)
                   ├─ pay──▶ get_cspr_market_data   (parentId=R)
                   ├─ pay──▶ get_rwa_price           (parentId=R)
                   └─ pay──▶ get_defi_yields         (parentId=R)
```

### Optional: budget-bounded cascades (on-chain enforcement)

Header-based attribution is trust-minimized but off-chain. For hard guarantees,
a cascade MAY be opened against an on-chain **budget controller** (CasCet's
`CascadeController`): the buyer deposits **one budget that caps the entire
tree**, the controller pays each hop out of it and *rejects* any hop that would
exceed the budget, and a configurable share of each child hop's earnings flows
back up to its parent hop's payee (recursive attribution). In this design the
contract, not the gateway, keeps an agent from overspending across a whole call
tree. CasCet's `CascadeController` is a July 2026 demo deployment of this idea:
the CasCet gateway does not call it, it is not in the payment path, and it is
not audited.

## Layer 4 — Discovery (x402 Bazaar)

A gateway SHOULD expose a [Bazaar](https://www.x402.org)-compatible catalog at
both `/.well-known/x402.json` and `/discovery/resources`, so an agent can find
paid MCP tools the same way it finds paid HTTP APIs. Each catalog item carries
the authoritative `accepts` block (scheme, network, amount, asset, `payTo`) plus
`metadata.protocol: "mcp"`, the `mcpEndpoint`, and the `tool` name.

## Conformance

An implementation is **conformant** if it:

- advertises `_meta.cascet.priceUsd` on every payable tool in `tools/list`
  (Layer 1); and
- settles `tools/call` via the standard x402 `exact` scheme and returns
  `x-cascet-payment-id` on settled calls (Layer 2); and
- forwards `x-cascet-parent-id` when it buys downstream while serving a call
  (Layer 3, cascade attribution).

The optional on-chain budget controller in Layer 3 and the Bazaar discovery of
Layer 4 are RECOMMENDED but not required for basic interoperability.

## Reference implementation

CasCet (this repository) implements Layers 1, 2 and 4, and the header part of
Layer 3:

- Header constants: [`packages/core/src/constants.ts`](../packages/core/src/constants.ts)
- Price advertisement + payment + parent-linking: [`packages/gateway/src/server.ts`](../packages/gateway/src/server.ts)
- Bazaar discovery: [`packages/gateway/src/discovery.ts`](../packages/gateway/src/discovery.ts)
- On-chain budget controller, a July 2026 demo deployment that the gateway does
  not call (not in the payment path, not audited):
  [`contracts/src/cascade_controller.rs`](../contracts/src/cascade_controller.rs)
- Autonomous buyer, demo code (prices, budgets, and buys tools via this
  convention): [`packages/agent/src/agent.ts`](../packages/agent/src/agent.ts)

## Open questions

- **Dynamic pricing.** `priceUsd` is a list price; per-request quotes (size- or
  load-based) currently surface only in the 402 challenge. A `pricing` hint
  object in `_meta.cascet` could advertise the pricing *model*.
- **Refunds / partial results.** This draft charges per successful call only;
  streaming or partial-result tools may want metered settlement (cf. per-second
  channels).
- **Cross-chain settlement.** `network` is CAIP-2 today; a tool priced on one
  chain but paid on another would need a settlement-routing hint.
