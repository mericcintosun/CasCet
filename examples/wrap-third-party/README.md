# Wrapping a third-party MCP server with CasCet

This example puts a CasCet paywall in front of the official reference server
[`@modelcontextprotocol/server-everything`](https://www.npmjs.com/package/@modelcontextprotocol/server-everything),
started with `npx` and not modified in any way. It runs on **Casper testnet**
and sells **three** of the server's tools per call over x402:

| Tool | Price | Raw token units | Notes |
| --- | --- | --- | --- |
| `echo` | $0.001 | 50,000,000 | |
| `get-sum` | $0.002 | 100,000,000 | |
| `trigger-long-running-operation` | $0.05 | 2,500,000,000 | `settleBeforeExecute`: the payment settles on-chain before the job starts |

Prices are converted at `asset.tokensPerUsd` (50 tokens per USD) with 9
decimals, so 1 token is 1,000,000,000 raw units.

`trigger-long-running-operation` is paid before it runs: the gateway waits
until the settlement has executed on-chain, then starts the job, which runs for
`duration` seconds (10 by default; the buyer picks the value). If settlement and
`duration` together take longer than the bridge's per-call deadline
(`CASCET_TIMEOUT_MS`, 200 s by default), the payment is final but the result
never reaches the MCP host. Keep `duration` well below the gateway's upstream
timeout (`timeouts.upstreamMs`, 60 s by default).

`get-tiny-image` stays free because it is listed in `pricing.freeTools`.
Every other tool of the upstream server is neither priced nor free, so the
gateway hides it from `tools/list` and rejects calls to it. That matters here:
`get-env` returns the environment of the process it runs in, and
`gzip-file-as-resource` fetches URLs you give it. Neither should ever be
reachable through a paid gateway.

The upstream version is pinned (`server-everything@2026.8.31`) so the tool set
under the paywall cannot change when a new version of that package is
published. Check the tool list again before you move the pin.

## What you need

- Node.js 22.12 or newer, pnpm, and a clone of this repository (the self-hosted
  facilitator lives in `tools/e2e`; it is not published to npm).
- The CasCet CLI 0.1.2 from npm. Every command below runs it pinned to that
  exact version, as `npx -y @cascet/cli@0.1.2`; in the clone,
  `node packages/cli/dist/cli.js` (after `pnpm build`) runs the same code.
  Never run this example with the deprecated 0.1.0: its gateway listens on
  every network interface, allows any website (CORS `*`) and passes every
  unpriced tool through for free, so it would serve `get-env` (the gateway's
  whole environment) and `gzip-file-as-resource` (fetches any URL) to anyone
  who can reach it. Its `connect` has no payTo or asset allowlist and makes the
  budgets optional, so it pays any seller in any token, on any Casper network.
- Three Casper testnet key pairs (ed25519 PEM files):
  - **seller**: receives the payments;
  - **fee payer**: the facilitator pays the gas for each settlement from this
    account, so it needs testnet CSPR;
  - **buyer**: the agent's wallet, which needs payment tokens.

  For a quick start, `pnpm --filter @cascet/e2e gen-keys` writes throwaway keys
  to `tools/e2e/keys/` (the folder is gitignored). Use `seller-data.pem` as the
  seller, `analyst.pem` as the fee payer and `agent.pem` as the buyer; each
  `.pub` file next to them holds the public key in hex. ed25519 keys from
  `casper-client keygen` work just as well. Never fund these keys on mainnet.

## Funding (testnet)

- **Fee payer:** import the key into Casper Wallet and request testnet CSPR
  from the faucet at <https://testnet.cspr.live/tools/faucet>.
- **Buyer:** the payment token is CX402, CasCet's test token
  (`hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3`,
  9 decimals; its on-chain symbol is `WCSPR`, but it is not Wrapped CSPR, so
  the config labels it `CX402`). It has no faucet: fill in the
  [Request test tokens](https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml)
  form with the buyer's account hash, and the maintainer sends a small amount
  by hand.

The buyer needs no CSPR: the facilitator pays the gas.

## Run it

All commands run from the repository root.

```bash
pnpm install --frozen-lockfile && pnpm build

# 1. payTo is the seller's account hash ("00" + 64 hex), never a public key.
npx -y @cascet/cli@0.1.2 account-hash "$(cat tools/e2e/keys/seller-data.pub)"
#    Paste the printed value into "payTo" in examples/wrap-third-party/cascet.config.json.

# 2. Start the self-hosted facilitator (testnet, 127.0.0.1:4501). It only
#    settles payments to the seller's account hash and in CX402.
#    pnpm runs it from tools/e2e, so pass the key as an absolute path.
CASCET_FACILITATOR_KEY="$PWD/tools/e2e/keys/analyst.pem" \
CASCET_SELLER_ACCOUNT_HASH=<the 00... value from step 1> \
pnpm --filter @cascet/e2e facilitator

# 3. In a second terminal, start the paid gateway (127.0.0.1:4410).
npx -y @cascet/cli@0.1.2 wrap examples/wrap-third-party/cascet.config.json

# 4. Discover the paid tools (x402 Bazaar format).
curl http://127.0.0.1:4410/.well-known/x402.json

# 5. The paying bridge. Your MCP host starts it: register this command and
#    these variables (with absolute paths) as a stdio MCP server in the host's
#    MCP config.
CASCET_KEY_PATH=tools/e2e/keys/agent.pem \
CASCET_NETWORK=casper:casper-test \
CASCET_ALLOWED_PAYTO=<the 00... value from step 1> \
CASCET_ALLOWED_ASSETS=hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3 \
CASCET_MAX_PER_CALL=2500000000 \
CASCET_MAX_SESSION=10000000000 \
npx -y @cascet/cli@0.1.2 connect http://127.0.0.1:4410/mcp
```

`connect` refuses to start without the payTo and asset allowlists and without
both budgets. The bridge then pays only this seller, only in this token, only
on testnet, at most 2.5 tokens per call and 10 tokens per session, and gives
each call up to 200 s (the `CASCET_TIMEOUT_MS` default), enough for the
gateway's longest paid call.

The facilitator listens on 127.0.0.1 only. To reach it from another machine,
start it with `CASCET_FACILITATOR_HOST=<address>` and a secret
`CASCET_FACILITATOR_TOKEN` (for example from `openssl rand -hex 32`; it refuses
a non-loopback address without one), and put the same token in
`facilitator.apiKey`; the gateway sends it in the `Authorization` header. The
gateway refuses a config that would send an `apiKey` over plain `http://` to
another host, so put that facilitator behind HTTPS and use an `https://`
`facilitator.url`.

## Why the self-hosted facilitator?

The hosted CSPR.cloud facilitator only settles CEP-3009 tokens whose
`transfer_with_authorization` takes a `value` argument (for example the
official Wrapped CSPR). CX402, CasCet's test token, on testnet and on mainnet,
is the earlier reference build that takes `amount`, so the hosted facilitator
cannot settle it. The self-hosted facilitator in `tools/e2e` builds its own
settlement in each token's style, `amount` for CX402 and `value` for
CEP-3009 tokens, and still settles to account hashes only. Background and
transaction evidence: [`docs/onchain.md`](../../docs/onchain.md#why-cascet-runs-its-own-x402-facilitator).

## Variant: Wrapped CSPR through the hosted facilitator

[`cascet.wcspr.config.json`](cascet.wcspr.config.json) sells the same three
tools for the official testnet Wrapped CSPR (WCSPR,
`hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e`, a
`cep3009-value` token: its `transfer_with_authorization` takes `value`), settled
by the hosted CSPR.cloud facilitator, on port 4411. No fee payer of your own is
needed: the hosted facilitator pays the gas. Five testnet payments that it
settled on 2026-12-24, some at other prices than in this file, are listed in
[`docs/onchain.md`](../../docs/onchain.md#payments-through-the-hosted-facilitator-december-2026).

- Put your CSPR.cloud access key in `facilitator.apiKey`, as a reference:
  write `"${CSPR_CLOUD_TOKEN}"` there and set `CSPR_CLOUD_TOKEN` in the
  gateway's environment, so the key never sits in the file. The gateway sends
  it raw in the `Authorization` header (`"authScheme": "raw"`; the hosted
  facilitator does not take `Bearer `).
- Fill in `payTo` as in step 1 above.
- Keep `settlement.nodeUrl`: the gateway reads this testnet node before the
  hosted facilitator verifies a payment, and refuses a payment whose nonce is
  already used, whose token does not take `value` or has a different name than
  the one signed, or that the payer's balance does not cover once the payer's
  other payments in flight are counted. The hosted facilitator's own nonce
  check does not work and it does not count payments in flight, so without a
  node those payments pass its verify, the run-then-settle tools run, and their
  settles revert: the seller is not paid and the hosted fee payer loses the gas. A node that
  cannot be read within 5 s gets the payment refused (`preflight_unavailable`;
  nothing is charged). See
  [The hosted facilitator](../../packages/gateway/README.md#the-hosted-facilitator).
- Skip step 2: the hosted facilitator pays the gas. The self-hosted
  facilitator settles Wrapped CSPR too (it sends `value` to `cep3009-value`
  tokens). To use it instead, run step 2 with the WCSPR package hash in
  `CASCET_ALLOWED_ASSETS` and set `facilitator` in this file as in
  `cascet.config.json`.
- In step 3, start the gateway with this file:
  `npx -y @cascet/cli@0.1.2 wrap examples/wrap-third-party/cascet.wcspr.config.json`.
- Buyers pay in WCSPR, which is testnet CSPR wrapped 1:1. A buyer with testnet
  CSPR from the faucet can wrap it from a clone of this repository (a dry run
  first, then `--send`):

  ```bash
  pnpm --filter @cascet/e2e wrap-wcspr 5 --key "$PWD/tools/e2e/keys/agent.pem"
  pnpm --filter @cascet/e2e wrap-wcspr 5 --key "$PWD/tools/e2e/keys/agent.pem" --send
  ```

  The first wrap of an account costs about 5.6 CSPR of gas (it also creates the
  account's cargo purse), and the account needs the amount plus the 10 CSPR gas
  limit up front; the dry run prints the expected cost. The script runs Odra's
  proxy session wasm from the local cargo registry: run `cargo fetch` in
  `contracts/` once (it needs Rust) to download it.
- In step 5, allow the WCSPR token in the buyer's bridge instead:
  `CASCET_ALLOWED_ASSETS=hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e`
  and connect to `http://localhost:4411/mcp`. With version 0.1.2 do not use the
  address the gateway prints, `http://127.0.0.1:4411/mcp`: the firewall in front
  of the hosted facilitator refuses a payment that contains an IP address. The
  call then fails with an error that mentions `HTTP 403`, and nothing is charged.

**Hosted fee payer (checked 2026-12-24):** the hosted facilitator's testnet fee
payer (account hash
`81d557c9dcaadea97c34d79bf7b6af07aa9d760e5dd1aabf78a45fb39e072c3a`, listed under
`signers` in `https://x402-facilitator.cspr.cloud/supported`) held 641.98 CSPR,
read with a read-only `query_balance` call. One settle has a gas limit of 2.5
CSPR, which that account must hold, and costs it 1.46 CSPR: 1.12 CSPR of gas, and
a quarter of the unused part of the limit, which Casper does not refund. If the
balance runs low, hosted settlements fail: the gateway answers each paid call
with `payment settlement failed` instead of the result, and nothing is charged.
Check the balance on [testnet.cspr.live](https://testnet.cspr.live) before you
rely on it.

The upstream server is unmodified: CasCet adds the paywall, receipts and
discovery around it.
