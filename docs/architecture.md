# How CasCet works

This page explains the parts of CasCet, how a paid call flows through them, where each part
runs and whom it trusts. To use CasCet, start with the [buyer guide](buyers.md) or the
[seller guide](sellers.md); they also explain the terms used here.

## The parts

| Part | What it does | Where it runs | Code |
|---|---|---|---|
| MCP host | runs the agent and starts its tools (Claude Code, Cursor and others) | buyer's machine | not CasCet |
| Bridge (`cascet connect`) | passes tool calls to a gateway; signs each payment, but only within the buyer's four limits; remembers tool definitions | buyer's machine, started by the MCP host | [`packages/cli`](../packages/cli), [`packages/client`](../packages/client) |
| Agent key | the Casper key the bridge signs with | a file on the buyer's machine | none |
| Gateway (`cascet wrap`) | shows priced and free tools; asks for payment; runs the tool; has the payment settled; writes receipts | seller's machine or server | [`packages/gateway`](../packages/gateway), [`packages/core`](../packages/core) |
| Seller's MCP server | the tools themselves | a process the gateway starts (stdio), or a Streamable HTTP URL | not CasCet |
| Facilitator | checks a signed payment and submits it to Casper; its fee payer pays the gas | CSPR.cloud (hosted), or the seller's machine (CasCet's own) | CasCet's own: [`tools/e2e`](../tools/e2e) |
| Token contract | holds balances and moves the money | Casper | official Wrapped CSPR is not CasCet's; CX402 (CasCet test token) is [`contracts/external/Cep18X402.wasm`](../contracts/external) |
| Website | setup page, paid tools list, seller page, live checks of the test gateway | [cascet.vercel.app](https://cascet.vercel.app) | [`apps/dashboard`](../apps/dashboard) |

## A paid call, step by step

```
        buyer's machine                          seller
┌──────────┐ stdio ┌──────────┐  HTTPS   ┌──────────┐ stdio or HTTP ┌────────────┐
│ MCP host │──────▶│  bridge  │─────────▶│ gateway  │──────────────▶│  seller's  │
│ + agent  │◀──────│ (limits) │◀─────────│          │◀──────────────│ MCP server │
└──────────┘       └──────────┘          └────┬─────┘               └────────────┘
                                              │ verify, settle
                                        ┌─────▼──────┐  transaction  ┌────────────┐
                                        │facilitator │──────────────▶│   token    │
                                        │(fee payer) │               │  contract  │
                                        └────────────┘               │ on Casper  │
                                                                     └────────────┘
```

1. The agent calls a tool. The MCP host sends `tools/call` to the bridge over stdio.
2. The bridge sends it to the gateway, `POST /mcp`, over HTTPS.
3. For a paid tool, the gateway answers HTTP 402 with a `PAYMENT-REQUIRED` header. It lists
   one payment option per token it accepts: amount, token, payTo, network and how long a
   signed payment may stay valid.
4. The bridge checks each option against the buyer's limits. If none passes, it signs
   nothing and returns an error to the agent. Otherwise it signs a
   `transfer_with_authorization` for the chosen option and sends the call again, with the
   signed payment in a `PAYMENT-SIGNATURE` header.
5. The gateway asks the facilitator to verify the payment, runs the tool, and, if the tool
   succeeded, asks the facilitator to settle. The facilitator submits the transaction and
   waits for it to execute. A tool the seller marks `settleBeforeExecute` settles first and
   runs after.
6. The gateway returns the tool's answer with a `PAYMENT-RESPONSE` header that names the
   transaction, and appends a receipt to its log.

## The payment

- **What the buyer signs.** An EIP-712 message, `TransferWithAuthorization`, for one token
  contract: from, to, amount, a validity window and a one-time nonce. The facilitator cannot
  change the payee or the amount, because the signature covers them.
- **Two token styles.** Official Wrapped CSPR takes the amount as `value` (CasCet calls this
  style `cep3009-value`). CX402 (CasCet test token) takes it as `amount` (`legacy-amount`).
  The hosted CSPR.cloud facilitator settles only `value` tokens. CasCet's own facilitator
  settles both.
- **Who pays what.** The buyer pays the price, in tokens, straight to the seller's payTo.
  The facilitator's fee payer pays the gas. CasCet takes no fee and never holds the money.
- **How long a signature is good for.** The gateway asks for a window (300 seconds on the
  public test gateway). The bridge refuses windows longer than 900 seconds.
- **No double spending.** The token contract refuses a nonce it has already used. The
  gateway also records each payment it accepts before running the tool, and refuses the same
  payment again, even after a restart.
- **Charged on success.** By default the tool runs first and the payment settles only if it
  succeeded. The trade-off for the seller: a payment that verifies but then fails to settle
  (for example, the buyer's balance was spent elsewhere) leaves that call unpaid.

## Trust boundaries

- **Buyer and gateway.** The bridge does not trust the gateway. It checks every payment
  request against the limits, refuses plain `http://` to a remote host, does not follow
  redirects with a payment attached, and holds back tools whose definitions changed since
  it first saw them.
- **Buyer and their own agent.** The limits live in the bridge. They do not stop an agent
  that can run commands as the buyer's OS user: it could read the key or edit the limits.
  The [buyer guide](buyers.md#keep-the-key-away-from-the-agent) explains how to keep the key
  out of its reach.
- **Gateway and the seller's MCP server.** The gateway starts a stdio server with only a
  minimal environment plus the variables the seller lists, so the gateway's own secrets do
  not leak to it. Tools the seller neither prices nor lists as free stay hidden.
- **Seller and facilitator.** The facilitator cannot redirect a payment, but it can fail
  or delay a settle. With the hosted facilitator and a node set in `settlement.nodeUrl`, the
  gateway first checks each payment against Casper (balance, nonce, token), which catches
  payments that would revert.
- **CasCet's own facilitator.** It listens on 127.0.0.1 unless given an address and a
  shared secret. It settles only to the payTo accounts and tokens it is told to, and caps the
  gas it spends per day. With a state file (required on mainnet), a restart never submits a
  payment twice.
- **Everyone and the chain.** The token contract checks the signature, the validity window
  and the nonce before it moves anything.

## Compatibility

- **x402.** CasCet speaks x402 version 2 over HTTP: the `PAYMENT-REQUIRED`,
  `PAYMENT-SIGNATURE` and `PAYMENT-RESPONSE` headers. A gateway takes them on `POST /mcp` and
  on `POST /tools/<tool name>`, which plain x402 HTTP clients can use (see
  [the buyer guide](buyers.md#pay-from-your-own-x402-client)).
- **Not supported yet: x402 over MCP.** x402 also defines a way to carry the payment inside
  MCP messages (`_meta["x402/payment"]`). CasCet does not support it, so clients built for it
  cannot pay a CasCet gateway, and `cascet connect` cannot pay servers that expect it.
- **Discovery.** A gateway lists its paid tools at `/.well-known/x402.json` and
  `/discovery/resources`, in the item format of x402's Bazaar. No Casper facilitator indexes
  them yet: on 2026-12-11 the hosted facilitator's `/supported` listed no extensions.
- **MCP.** The gateway serves MCP over Streamable HTTP at `POST /mcp`, with JSON answers. The
  bridge speaks stdio to the MCP host. The public test gateway is listed in the official MCP
  Registry ([`registry/server.json`](../registry/server.json)).
- **Clients.** The bridge uses CasCet's TypeScript client ([`packages/client`](../packages/client)).
  There is also a Python client ([`clients/python`](../clients/python)).

## How CasCet relates to x402's own spend controls

Checked in December 2026, against `@x402/core` and `@x402/casper` 2.29. CasCet builds on
these packages. Their client already has spend controls: a cap per payment, and a list of
allowed tokens. By default it allows only the network's default token, capped at $1.

For buyers, CasCet adds a bridge that will not start without a seller allowlist, a token
allowlist, a per-call cap and a session cap, and that pins tool definitions. For sellers, it
adds a gateway in front of an existing MCP server, with no code changes, and settlement on
Casper. It is weaker in two ways: its caps are in token units, not dollars, and the session
total starts again when the bridge restarts.

## Background: cascades

A cascade is a paid tool that buys from other paid tools. A portfolio-analysis tool, for
example, may buy a price feed and real-world-asset data, each a paid service of its own. An
x402 payment pays one server for one request, so CasCet links such payments into a chain.

- **In the live flow,** the gateway passes each call's payment id to the seller's tool
  (`_meta.cascet.paymentId`). If that tool pays another CasCet gateway, its client sends the
  id along in an `x-cascet-parent-id` header, and the second receipt records it as its
  parent. The receipts then rebuild into a payment graph, with no central coordinator.
  [`servers/portfolio-analyst`](../servers/portfolio-analyst) is an example. A gateway can
  also record each receipt in CasCet's `ReceiptRegistry` contract (the `anchoring`
  setting); the public test gateway has this turned off.
- **The `CascadeController` contract** is an on-chain version of a budget for a whole tree
  of calls: one deposit caps the tree, the contract refuses any hop over budget, and a share
  of a child hop's earnings goes up to its parent. It was run on Casper mainnet on
  2026-07-22, through the contracts CLI, including a hop the contract refused for going over
  budget. It is not part of the live payment flow and it is not audited. Details and
  transactions: [docs/onchain.md](onchain.md#cascade-primitive-proven-on-mainnet).
- **The wire convention** for prices in `tools/list`, payments and parent ids is written up
  as a proposal in [docs/x402-mcp-spec.md](x402-mcp-spec.md).

## Demo: an autonomous buyer

[`packages/agent`](../packages/agent) is demo code: private, not published on npm, and
without tests. Given a goal, Claude (by default `claude-opus-4-8`) reads the prices a
gateway lists in `tools/list` (`_meta.cascet.priceUsd`), picks the tools worth buying, and
pays through CasCet's client within a fixed budget. A refused payment goes back to Claude,
which works with what it already bought. How to run it:
[CONTRIBUTING.md](../CONTRIBUTING.md#maintainer-demos).

## Why Casper

- **The token x402 needs already exists.** Official Wrapped CSPR has
  `transfer_with_authorization`, the signed transfer x402 uses, on mainnet and on testnet
  (checked on chain on 2026-12-11).
- **x402 supports Casper upstream.** The x402 project publishes a Casper package,
  `@x402/casper`, and CSPR.cloud runs a hosted facilitator for mainnet and testnet.
- **A settle's cost has a known ceiling.** Casper charges a transaction's gas limit and
  refunds 75% of the unused part, so a settle never costs more than its limit.
- **Blocks come about every 8 seconds.** Over the last 450 mainnet blocks on 2026-12-11 the
  average was 8.0 seconds. A paid call took 4 to 14 seconds in our testnet runs.

## Repository layout

| Path | What |
|---|---|
| [`packages/core`](../packages/core) | config schema, shared types, receipts and the payment graph |
| [`packages/client`](../packages/client) | buyer side: the paying `fetch` with the limits, tool pinning, the stdio bridge |
| [`packages/gateway`](../packages/gateway) | seller side: wraps an MCP server, prices tools, runs the x402 flow |
| [`packages/cli`](../packages/cli) | the `cascet` command: `init`, `wrap`, `connect`, `account-hash` |
| [`packages/agent`](../packages/agent) | the demo autonomous buyer (private, not published) |
| [`clients/python`](../clients/python) | x402 paying client for Python |
| [`servers/casper-defi-data`](../servers/casper-defi-data) | the MCP server behind the public test gateway: CSPR market data, RWA prices, DeFi yields |
| [`servers/portfolio-analyst`](../servers/portfolio-analyst) | a paid MCP server that buys from `casper-defi-data` (a cascade) |
| [`apps/dashboard`](../apps/dashboard) | the website, [cascet.vercel.app](https://cascet.vercel.app) |
| [`contracts`](../contracts) | Odra 2.9.1 contracts (`ReceiptRegistry`, `RevenueSplit`, `CascadeController`, `PaymentChannel`, `DemoToken`) and the CX402 token build |
| [`tools/e2e`](../tools/e2e) | CasCet's own facilitator and the end-to-end demos |
| [`examples/wrap-third-party`](../examples/wrap-third-party) | wrapping the official `server-everything` MCP server on testnet |
| [`registry`](../registry) | the MCP Registry entry for the public test gateway |

Built with TypeScript on Node.js (pnpm workspaces), `@x402/core` and `@x402/casper` 2.29,
the MCP TypeScript SDK, Next.js 15 for the website, Python for the second client, and Rust
with Odra 2.9.1 for the contracts.

## Roadmap

- **Now (December 2026).** Live on Casper testnet, with a public test gateway listed in the
  official MCP Registry. `@cascet/cli` and its libraries are at 0.1.1 on npm, published with
  provenance.
- **January 2027 (planned).** Mainnet with invited design partners, on the x402 payment
  path only: buyers pay sellers in official Wrapped CSPR, and a facilitator settles. CasCet's
  own July 2026 mainnet contracts stay out of that path. The exact route to get official
  Wrapped CSPR will be documented after the maintainer's rehearsal.
- **By end of March 2027.** The design-partner period runs from January to March 2027. With
  each partner's OK, the results are published together.
- **Later (ideas, not scheduled).** Paying over x402's MCP transport as well as HTTP; a
  spending limit that survives a restart; reading gateway secrets from environment variables
  instead of the config file.
