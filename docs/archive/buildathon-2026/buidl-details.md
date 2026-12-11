> Historical (July 2026). Kept for the record; it does not describe CasCet today.

# CasCet

Turn any MCP server into a paid service. Per-tool x402 micropayments, with cascading agent-to-agent payment chains, settled on Casper. Live on mainnet.

Casper Agentic Buildathon 2026, Casper Innovation Track (finalist).

## The problem

AI agents reach the outside world through MCP servers: small tools that fetch a price, run an analysis, or query a chain. Developers ship thousands of them, and almost all are free, because there is no clean way to charge an autonomous agent per call. An agent cannot fill in a card form or manage a subscription.

x402 (HTTP 402, Payment Required) fixes paying for a single request. But every x402 tool today is a point-to-point vending machine, and real agent work composes. A paid portfolio-analysis tool internally needs a paid price feed and a paid RWA feed, each a paid service of its own. Nobody settles those payment chains. CasCet does.

## What CasCet does

CasCet is the monetization layer for MCP on Casper, plus the piece no one else has shipped: composable, multi-hop (cascading) payments.

Wrap. One command puts a paywall in front of any existing MCP server. Set a price per tool, agents pay per call in a CEP-18 token over x402, and your tool code stays unchanged.

Connect. A bridge lets any MCP host (Claude Code, Claude Desktop, Cursor) call paid servers, answering 402 challenges automatically under a spending budget you set.

Cascade. When a paid tool buys from other paid tools, CasCet composes the payments into a chain, links every hop to its parent on-chain, and anchors every receipt. The CascadeController contract adds an on-chain budget cap and revenue attribution for the whole tree.

See it. A live dashboard and an on-chain economy explorer show revenue, receipts with cspr.live settlement links, and the cascading payment graph. Both are rebuilt straight from the on-chain ReceiptRegistry, so the numbers are verifiable from chain data, not an off-chain cache.

## The primitive: budget-bounded cascades with recursive attribution

CasCet's headline is a machine-to-machine primitive that only makes sense once payments compose into trees. The CascadeController contract turns a cascade into a programmable supply chain. This is not a whitepaper primitive: the full lifecycle ran live on Casper mainnet (see "Live on Casper mainnet" below), every step verifiable on cspr.live.

On-chain budget tree. An agent opens a cascade with one deposit that caps the whole call tree. Every hop is paid from it, and the contract refuses any hop that would exceed the budget. The cap is enforced by construction, not by trusting the gateway. A plain agent wallet only caps per-call spend; this caps the entire tree.

Recursive attribution. A configurable share of a child hop's earnings flows up to the parent hop's payee, so the service that composed a tool earns a margin on what it resells. The payment graph becomes the revenue-sharing graph.

Status: the CascadeController is a standalone primitive today. It ran on mainnet through the contracts CLI and is not yet wired into the gateway's live payment flow; that integration is the next milestone.

For high-frequency traffic, a PaymentChannel contract lets an agent open a channel with one deposit, authorize thousands of calls off-chain with signed vouchers, and settle with two on-chain writes.

## The autonomous buyer

The seller side turns MCP tools into paid services. The buyer makes that economy self-driving. Given a DeFi or RWA goal, a real Claude agent discovers the paid tools a gateway advertises together with their x402 prices, decides which are worth buying, pays each call per x402 out of a fixed budget, adapts when the paywall rejects an over-budget call, and writes a recommendation grounded in the data it actually purchased. There is no hardcoded tool list and no fixed sequence: the model reads prices and chooses.

You can run it for free with real Claude on a Max or Pro plan through the connect bridge, with no paid API key. Tool discovery, x402 pricing, per-call payment, budget enforcement, cascade receipts, and settlement are all real.

## Two clients: TypeScript and Python

Agents are written in both languages, so CasCet ships a paying client for each. The Python client builds the same EIP-712 authorization digest as the TypeScript one and signs it with a Casper key. Both have settled real payments on-chain, on mainnet and testnet.

## Live on Casper mainnet

CasCet is not a testnet demo. The full contract set is deployed on Casper mainnet, and a real x402 payment has settled there from both clients.

Mainnet, chain "casper" (open at cspr.live/contract-package/HASH):

- Cep18X402 payment token: 8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41
- ReceiptRegistry: f86bef35062e92d06b8171cf4131fdf557463589aca9112a348e5eb24159eb93
- RevenueSplit: 269afcceb147db41f68f5721df7b3957e5efeefb3bedbb9deba324c3a45d09c5
- CascadeController: c7e56988214c62dc5eda20b14894a7514f7388560850b6db3094758363a62189
- PaymentChannel: db2dc42b76f354e7716cafea8619ae6bc85fe50bc3e73979c2360dbba1458c57
- DemoToken (CEP-18): 3da88daf3f276d915ea4f6734e0d4b3d4781358734c369b95de028a2c094fe74

Real x402 settlements on mainnet (0.5 CasCet X402 Token via transfer_with_authorization, status Success; the token's on-chain symbol is WCSPR, but it is not the official Wrapped CSPR):

- TypeScript client: https://cspr.live/transaction/2c66141c324216f4966f2d565c64c55cb37047cfc86b9863717d08d1b60a3bd1
- Python client: https://cspr.live/transaction/754224da36db9ecaef8399e720fc04fc2bc4605b383c63964788860db25533b7

The cascade primitive itself is proven on mainnet, not just deployed. A full cascade lifecycle ran on-chain against the DemoToken CEP-18 (cascade id 0, a 100-token budget), and every step is verifiable on cspr.live:

- open the 100-token budget: https://cspr.live/transaction/03c9b08b50e9999612748853e958d2668583a16ea47ddc996b587de3d3cc4c76
- charge a root hop, 40 to the analyst: https://cspr.live/transaction/7b293e54fdbd73e3e959c529c4a465b4c6e2c5d12eff965ac89d1593ffe72321
- charge a child hop, 20 gross with 20% attribution up, so 16 goes to the data provider and 4 flows back to the analyst: https://cspr.live/transaction/999396c44ad6af738000e20928faff4c49978d63571ceaaa8ba9010602d68b9a
- an over-budget hop reverts BudgetExceeded (User error 5), the cap enforced by construction: https://cspr.live/transaction/abf672055e5c2fe7c6407a3ebffa1954598583724871dd35b9fe0a08434c1a09
- close and refund the unspent 40 to the owner: https://cspr.live/transaction/2c1aa62c6114b436e9214ac1fdfa9efbaf77c1c0a406a893e592bb9a9565d406

After close the contract holds zero tokens and the analyst's balance is exactly 44 (40 from the root hop plus the 4-token attribution from its child): the recursive revenue split, settled on Casper mainnet. The analyst and data-provider payees in this run were two accounts CasCet controls, so it proves the contract's accounting rather than third-party usage.

Everything is also live on testnet. The full address list for both networks is in the repo: https://github.com/mericcintosun/CasCet/blob/main/docs/onchain.md

## Security

CasCet has not been externally audited. Before mainnet, an internal review covered the Odra contracts, the payment path and the dashboard, and the contracts were redeployed to mainnet with its fixes: the facilitator refuses to sponsor payments outside its payTo and asset allowlists, the paying client can pin the sellers and token it will pay, payment-channel vouchers are bound to their contract and chain so they cannot be replayed across deployments, and the fund-moving contracts follow checks-effects-interactions. A second internal review, a multi-agent review of the whole repository on 2026-10-20, drives the current hardening work (npm 0.1.1, where `cascet connect` requires the allowlists and budgets); no external audit is scheduled, so the contracts that hold funds stay out of the payment path until they are audited. The five CasCet contract packages on mainnet are locked (not upgradable); the payment token package is upgradable by the operator key. No secrets are committed to the repository. The full policy is in SECURITY.md.

One detail explains why CasCet self-hosts a facilitator. In July 2026 the Casper x402 stack renamed the settle argument from "amount" to "value" to follow CEP-3009 (make-software/casper-x402 commit 3ee705ec), and the hosted facilitator moved with it. CasCet's x402 token is the earlier reference build that expects "amount", so a hosted settle against it reverts. CasCet now runs the official x402 v2 stack (@x402/core and @x402/casper 2.29) in its gateway and client, accepts the official Wrapped CSPR alongside its own token, and routes each token to a facilitator that settles it: CasCet's own fee-sponsored facilitator settles both styles, and the hosted CSPR.cloud facilitator settles Wrapped CSPR.

## SDK on npm

The toolchain is published: @cascet/core, @cascet/client, @cascet/gateway, and @cascet/cli. A developer runs npx @cascet/cli init, wrap, or connect to price a server or to pay one. Use version 0.1.1 or later; 0.1.0 predates the payment-path fixes and is unsupported.

## Also built

Every gateway serves an x402 Bazaar catalog at /.well-known/x402.json, so any x402 agent can discover CasCet-monetized tools. A live on-chain explorer rebuilds the whole economy from the ReceiptRegistry and links each receipt to cspr.live. There is also a proposed reusable spec for paid MCP over x402 with cascade attribution (docs/x402-mcp-spec.md).

## Why Casper

Instant deterministic finality. A three-hop payment chain would stall waiting on probabilistic finality; on Casper each hop settles in seconds, with certainty. On-chain revenue splits run through an Odra contract, enforced at the contract level rather than by trusting an off-chain ledger. Fees are predictable, so agents can budget their spending.

## Links

- Live site: https://cascet.vercel.app
- Demo video (2:43): https://youtu.be/ZwHakuOdfiw
- Code: https://github.com/mericcintosun/CasCet
- On-chain addresses (mainnet + testnet): https://github.com/mericcintosun/CasCet/blob/main/docs/onchain.md
- npm: https://www.npmjs.com/package/@cascet/cli
