# @cascet/gateway

The seller side of [CasCet](https://github.com/mericcintosun/CasCet): agent
payments for MCP tools on Casper, under spending limits. The gateway puts a
paywall in front of an MCP server, with no code changes: you set a price per
tool, and buyers' agents pay per call over x402, straight to your account. It
speaks MCP (tools subset, JSON over Streamable HTTP) to buyers on `POST /mcp`
and forwards calls to the upstream MCP server it wraps.

```ts
import { cascetConfigSchema } from "@cascet/core";
import { startGateway } from "@cascet/gateway";

const gateway = await startGateway(cascetConfigSchema.parse(config));
// gateway.url → http://127.0.0.1:4402/mcp
```

Or from the command line, with [@cascet/cli](https://www.npmjs.com/package/@cascet/cli):
`cascet wrap cascet.config.json`.

This README describes version 0.1.2, which needs Node.js 22.12 or newer. The
[changelog](https://github.com/mericcintosun/CasCet/blob/main/CHANGELOG.md) lists
what changed since 0.1.1 and what to do when you upgrade.

## Configuration (gateway fields)

| Field | Default | Meaning |
|---|---|---|
| `payTo` | | The payee's **account hash**: `00` + 64 hex or `account-hash-<64 hex>`. Get it from a public key with `cascet account-hash <public-key>` (@cascet/cli). A contract-package payee (`01…`) is refused at startup: casper-x402 1.0.0 settles every payment to an account-hash key, so it could never settle. |
| `host` | `127.0.0.1` | Interface to listen on. Use `0.0.0.0` only for a deployment that must be reachable from other hosts. |
| `port` | `4402` | `0` picks a free port. |
| `publicUrl` | none | Public origin (`https://mcp.example.com`) when the gateway runs behind a reverse proxy or tunnel. Discovery and 402 challenges name it instead of the request's own scheme and Host, which behind a TLS proxy is `http://`. |
| `buyerHelpUrl` | none | Where a caller without a paying client learns to pay. Unset, each priced tool's description in `tools/list` ends with `[PAID: <price> per call via x402/Casper]`, byte for byte the note of 0.1.1, and an unpaid call gets the message `Payment required: pay per call with cascet connect. Setup: https://cascet.vercel.app/connect`. Set, the note ends with `. Pay with cascet connect: <buyerHelpUrl>]` and the message names it. An `https://` URL with a lower-case host and a plain path, no query or fragment, at most 200 characters. Buyers on 0.1.2 or later leave the price out of their tool pins, so a new price does not quarantine a tool, but a new or changed URL does, once (CasCet's own page counts as no URL). Buyers on 0.1.1 pin the whole description: setting `buyerHelpUrl`, even to CasCet's page, quarantines every paid tool for them until they accept it. |
| `cors.allowedOrigins` | `[]` | Exact origins (`https://app.example`) allowed to call the gateway from a browser. `*` and `null` are rejected. |
| `pricing.tools.<name>` | | `{ price: "$0.01", description?, settleBeforeExecute?: false, assets?: ["<asset id>", …] }` |
| `pricing.default` | none | Price for every upstream tool that is neither in `tools` nor in `freeTools` (also takes `assets`). |
| `pricing.freeTools` | `[]` | Upstream tools served free of charge. |
| `pricing.*.assets` | every asset | The assets a price accepts, by id. The 402 lists them in config order, not in the order of this list. |
| `asset` / `assets` | | One token (`asset`) or several (`assets`, in order of preference); set exactly one. See *Accepting several tokens*. |
| `asset.authorization` | from `packageHash` | The token's `transfer_with_authorization` ABI: `"legacy-amount"` (CasCet's own x402 token, takes `amount`) or `"cep3009-value"` (CEP-3009 tokens such as Wrapped CSPR, take `value`). CasCet's tokens default to the first, every other token to the second. Buyers see it as `extra.authorizationStyle`. A legacy-amount asset settled by the hosted facilitator is a config error. |
| `asset.id` | lower-cased `symbol`, or the package hash when `symbol` is blank | Handle used by `pricing.*.assets`. Two assets with the same symbol need explicit ids. |
| `asset.name`, `asset.version` | | The token's EIP-712 domain. At most 100 and 20 UTF-16 units, and no lone surrogates: CasCet buyers refuse anything else. |
| `asset.tokensPerUsd` | `50` off mainnet; required on `casper:casper` | How many whole tokens one US dollar buys: a fixed rate you keep by hand, which turns every USD price into a token amount. For WCSPR it is about 1 / (the CSPR price in USD); when the price moves, edit it and restart. `50` is a testnet demo rate, so a `casper:casper` config without the field is refused. `cascet wrap` prints what each price comes to at this rate. |
| `asset.facilitator` | `"default"` | The facilitator that verifies and settles this asset: a key of `facilitators`, or `"default"` (the top-level `facilitator`). |
| `facilitator` | the hosted facilitator | The `"default"` facilitator: `{ url, apiKey?, authScheme?, timeoutMs? }`. Write `apiKey` as a reference, `"${CSPR_CLOUD_TOKEN}"` (see *Secrets from the environment*). A config whose `url` would carry the `apiKey` over plain http to another host is refused: use `https://`, or plain http only to this machine (`localhost`, `127.0.0.1`, `[::1]`). |
| `facilitators.<name>` | `{}` | More facilitators, same fields, for assets that name them. |
| `facilitator.authScheme` | `"raw"` | How `apiKey` is sent: `raw` (`Authorization: <key>`, what the hosted CSPR.cloud facilitator expects; `bearer` is refused for it) or `bearer` (`Authorization: Bearer <key>`). |
| `facilitator.timeoutMs` | none | Per-request timeout of this facilitator; replaces `timeouts.facilitatorMs` and `timeouts.settleMs` for its calls. |
| `timeouts.facilitatorMs` | `15000` | Facilitator `/verify` and `/supported`. |
| `timeouts.settleMs` | `90000` | Facilitator `/settle` (a Casper facilitator answers after the transfer executed). x402's automatic second call for a settlement reported as pending shares it. |
| `timeouts.upstreamMs` | `60000` | One upstream MCP request. |
| `settlement.nodeUrl` | `anchoring.nodeUrl` | Casper node used for read-only checks: when a settlement fails, and before the hosted facilitator verifies a payment (see *The hosted facilitator*). Without it both are off. On `casper:casper` a config whose assets the hosted facilitator settles is refused without it (or `anchoring.nodeUrl`): use a mainnet node such as `https://node.mainnet.casper.network/rpc`, or one you run. |
| `settlement.eventScanWindow` | `64` | Recent token events a check scans. |
| `settlement.acceptThirdPartySettlement` | `false` | See *Settlement preemption*. |
| `receipts.expose` | `"off"` | Who may read `GET /receipts`: `"off"` (404 for everyone) or `"token"` (only `Authorization: Bearer <CASCET_RECEIPTS_TOKEN>`). See *Receipts and privacy*. |
| `anchoring.gasMotes` | `2500000000` | Gas limit per anchor. On success Casper charges the gas consumed plus a quarter of the unused limit (a reverted anchor costs the whole limit): an anchor consumed about 1.15 CSPR on testnet, so about 1.49 CSPR at this default, paid by the anchoring key. See *Who pays the gas*. |
| `anchoring.chainName` | from `network` | `casper` for `casper:casper`, `casper-test` for `casper:casper-test`. |
| `anchoring.confirmTimeoutMs` | `120000` | How long to wait for an anchor to execute. |
| `anchoring.maxConsecutiveFailures` / `cooldownMs` | `3` / `600000` | Circuit breaker for anchoring. |
| `upstream.env` / `upstream.cwd` | | Environment and working directory of a stdio upstream. `upstream.env` values may hold `${NAME}` references. |
| `upstream.headers` | none | Headers sent with every request to an http upstream, such as `{ "Authorization": "Bearer ${ALLIUM_API_KEY}" }`. Values may hold `${NAME}` references. Sent only over `https://`, or plain http to this machine (`localhost`, `127.0.0.1`, `[::1]`); headers the MCP transport sets itself (`Accept`, `Content-Type`, `Mcp-Session-Id`, `Mcp-Protocol-Version`, `Host`, …) are refused. |

**An upstream tool that is neither priced nor listed in `pricing.freeTools` is
hidden from `tools/list` and refused on `tools/call`.** Nothing is served for
free by accident.

**A stdio upstream does not inherit the gateway's environment.** It gets the
MCP SDK's minimal default set (HOME, LOGNAME, PATH, SHELL, TERM, USER on
POSIX) plus exactly `upstream.env`. Pass any secret the upstream needs there,
as a reference to the gateway's environment.

### Secrets from the environment

A facilitator's `apiKey` and the values of `upstream.env` and
`upstream.headers` may hold `${NAME}` references to the gateway's own
environment, so the config file holds no secret:

```json
{
  "upstream": { "type": "http", "url": "https://mcp.example.com/mcp", "headers": { "Authorization": "Bearer ${ALLIUM_API_KEY}" } },
  "facilitator": { "apiKey": "${CSPR_CLOUD_TOKEN}" }
}
```

The gateway resolves them once, when it starts (a systemd `EnvironmentFile`
or a secret manager can supply the variables), and refuses to start when a
referenced variable is unset or empty: the error names the variable and the
field, never a value. Resolved values are never logged. `NAME` is letters,
digits and `_`, not starting with a digit; write `$${` for a literal `${`. A
library caller passes the environment as `startGateway(cfg, { env })`
(default `process.env`). `cascet wrap` warns at start-up when a config file
that group or others can read holds, written out, an `apiKey`, an
`upstream.headers` value, or an `upstream.env` value whose name looks secret
(it contains `KEY`, `TOKEN`, `SECRET`, `PASS`, `AUTH`, `CRED`, `BEARER` or
`COOKIE`). The warning names the fields, never their values.

**Buyer timeouts must be longer than the longest paid call:
`facilitatorMs + upstreamMs + settleMs`** (165 s with the defaults). In the
default mode the gateway answers a paid call only after the tool ran and the
payment settled; a buyer that gives up earlier may be charged without
receiving the result. With several facilitators the gateway sizes this with
the slowest one. x402's automatic second settle call for a settlement
reported as pending stays within the same `settleMs`. With
`settlement.nodeUrl` (or `anchoring.nodeUrl`) set, add up to 15 s for the
on-chain check of a settlement that did not succeed and, when the hosted
facilitator settles one of the assets, 5 s for the on-chain preflight of its
payments (185 s with the defaults). When a tool settles before it runs
(`settleBeforeExecute`), add the upstream ping that precedes its settlement:
`upstreamMs`, at most 5 s (170 s with the defaults, 190 s with a node).

## Accepting several tokens

A gateway can sell in several tokens at once, for example CX402, CasCet's
own test token (legacy-amount, settled by a self-hosted facilitator), next to
the official Wrapped CSPR (cep3009-value, settled by the hosted facilitator),
on testnet:

```json
{
  "assets": [
    { "id": "cx402", "packageHash": "hash-cb65a928…35c3", "name": "CasCet X402 Token", "symbol": "CX402", "facilitator": "self" },
    { "id": "wcspr", "packageHash": "hash-3d80df21…7c1e", "name": "Wrapped CSPR", "symbol": "WCSPR", "decimals": 9, "tokensPerUsd": 20 }
  ],
  "facilitator": { "url": "https://x402-facilitator.cspr.cloud", "apiKey": "${CSPR_CLOUD_TOKEN}" },
  "facilitators": { "self": { "url": "http://127.0.0.1:4501", "apiKey": "${CASCET_FACILITATOR_TOKEN}", "authScheme": "bearer" } },
  "pricing": { "tools": { "search": { "price": "$0.01" }, "report": { "price": "$0.05", "assets": ["wcspr"] } } }
}
```

- Every 402 lists one `accepts` entry per token the tool accepts, in config
  order, each with its amount (converted with that token's `tokensPerUsd` and
  `decimals`) and `extra` `{ name, version, symbol, decimals,
  authorizationStyle }`. x402 buyers take the first entry they can pay unless
  their policy prefers another.
- Verify and settle go to the facilitator of the token the buyer paid in
  (x402 itself would pick one facilitator per network). A payment in a token
  the tool does not accept is refused before any facilitator is asked.
- Startup fails when a facilitator does not answer `/supported`, does not
  support x402 v2 `exact` payments on the gateway's network, or asks for a
  payment flow the gateway does not support (see *Payment flow*), and when a
  price rounds to zero units of one of its tokens. Each facilitator's own
  answer is checked, and the error names the facilitator and the asset.
- The hosted facilitator gets the raw access key, and requirements without
  CasCet's own `extra.authorizationStyle` (no facilitator needs it; buyers
  still see it). With a node configured, the gateway preflights its payments
  on-chain (see *The hosted facilitator*).
- Receipts, `_meta.cascet` (`asset`, `assetSymbol`, `amountRaw`) and the
  on-chain settlement check use the token and amount of each payment's matched
  requirements; `GET /pricing` and the discovery document list every token of
  every tool.
- Give every asset its own `symbol`: receipts, `_meta.cascet` and the payment
  graph label amounts by `assetSymbol`, so two tokens with one symbol (CasCet's
  token and the official Wrapped CSPR both called "WCSPR", say) would be told
  apart only by the package hash in `asset`. The gateway warns at startup when
  two assets share a symbol. Keep `WCSPR` for the official Wrapped CSPR, and
  call CasCet's own token `CX402`.

## The hosted facilitator

The hosted CSPR.cloud facilitator (`https://x402-facilitator.cspr.cloud`)
settles CEP-3009 tokens only (`value`); a legacy-amount asset routed to it is
a config error. It gets the raw access key, and requirements without CasCet's
own `extra.authorizationStyle`.

Its firewall answers any request that holds a URL with an IPv4 address with an
HTML page and HTTP 403 (seen on 2026-12-24), and buyers echo the gateway's
address in the payment's `resource`. The gateway therefore leaves `resource`
and `extensions` out of what it sends there when they hold such a URL, so a
gateway opened as `http://127.0.0.1:4402/mcp` works; 0.1.2 does not do this yet
and must be opened by a name (`http://localhost:4402/mcp`, or a `publicUrl`
with a domain name).

Its nonce pre-check (@x402/casper 2.29) does not work: an authorization whose
nonce was already used on-chain passes its verify, the tool runs, and the
settle reverts at the hosted fee payer's expense. With `settlement.nodeUrl` (or
`anchoring.nodeUrl`) set, the gateway therefore checks every payment in an
asset the hosted facilitator settles against the token's on-chain state
before the facilitator verifies it, as CasCet's self-hosted facilitator does
for its own assets: the token's `transfer_with_authorization` takes the
configured style's argument, the nonce is unused, the token's `name` is the
signed EIP-712 name, and the payer's balance covers the price plus the
payer's other payments in flight in that token (below). A payment that
fails a check gets a 402 naming it (`nonce_already_used`,
`insufficient_funds`, `authorization_style_mismatch`,
`token_domain_mismatch`, `unsupported_asset`). When the node cannot be read
within 5 s (all of a payment's reads together, before and after verify) the
payment is refused with `preflight_unavailable` (fail closed: nothing was
charged and the buyer may retry). Without a node the gateway warns at
startup that this preflight is off.

Payments in flight count against the balance, because the balance a payment
is checked against does not show the payer's payments that have not settled
yet. A payment that passes the preflight and that the hosted facilitator
then verifies reserves its amount for its payer and token; the balance must
cover it on top of the payer's reservations, before verify and again once it
is verified. The gateway then reads the balance once more, the payment
counting meanwhile, and refuses the payment unless that balance covers it
too: a payment of the payer that settled while this one was being verified
no longer counts as in flight, and only a fresh read shows what it spent.
Only verified payments count: the gateway's own checks do not
verify the signature, so a payment forged from a payer's public key, which
the facilitator refuses, never holds back the payer's real payments. A
reservation lasts until its call ends: when its settlement finishes (settled
or failed; with `settleBeforeExecute`, before the tool runs), or when the
call ends without one (the gateway refused the verified payment, the tool
failed or timed out, anything threw). A payment whose settlement outcome is
unknown keeps counting after its call, because its transfer may still
execute, until its authorization can no longer execute (2 minutes after its
`validBefore`), unless the on-chain check of that settlement found its nonce
already used. Until then the payer's next payment in that token passes only
if the balance covers both. Of two concurrent payments that one balance
funds, only one passes; the other gets `insufficient_funds: insufficient
balance once 1 in-flight payment is counted` and nothing runs for it. A
reservation that is somehow never released stops counting 2 minutes after
its authorization's `validBefore`, when the authorization can no longer
execute. The gateway tracks at most 10 000 payments in flight and refuses
new ones beyond that (`preflight_unavailable: too many payments in flight;
retry later`) rather than forget one. After a restart the gateway counts
again, until they expire, the payments in a preflighted token whose receipt
says `unknown` or that have a write-ahead record but no receipt, because the
process died during the call (a receipt does not say whether the on-chain
check found the nonce used, so those count again too). Like the replay guard, this
is per gateway: gateways that share a payer and a token do not see each
other's payments.

## Who pays the gas

The buyer pays the price, and the seller receives all of it. The network fees
of a paid call are paid by whoever submits its transactions:

- **The settle**: the facilitator's fee payer. For the assets the hosted
  facilitator settles, that is CSPR.cloud's fee payer; for a self-hosted
  facilitator, the fee payer of whoever runs it (you, when you run your own).
  A Wrapped CSPR settle took about 1.1 to 1.5 CSPR on testnet: it consumed
  about 1.12 CSPR (2026-11-02), which comes to about 1.46 CSPR under the
  2.5 CSPR gas limit CasCet's self-hosted facilitator sets for it. A CX402
  (CasCet test token, legacy-amount) settle consumes about 2.7 CSPR and costs
  about 3.0 CSPR under that facilitator's 4 CSPR limit.
- **The anchor** (only with `anchoring`): the anchoring key, once per settled
  receipt. An anchor consumed about 1.15 CSPR on testnet, so about 1.49 CSPR
  at the default `anchoring.gasMotes`.

On success Casper charges the gas consumed plus a quarter of the unused gas
limit; a reverted transaction costs its whole limit. `cascet wrap` warns at
start-up about each tool priced below the settle gas of an asset that a
facilitator other than the hosted one settles
(`EXPECTED_SETTLE_FEE_MOTES_BY_STYLE` in `@cascet/core`).

## Payment flow

1. A `tools/call` for a priced tool without `PAYMENT-SIGNATURE` gets HTTP 402
   with the x402 `PAYMENT-REQUIRED` header and a JSON-RPC error body
   (`code: -32002`, `message`: `Payment required: pay per call with cascet
   connect. Setup: <buyerHelpUrl>`, `data`: the decoded PaymentRequired object).
2. With a payment, the gateway first checks the authorization locally, before
   the facilitator is asked:
   - the token (`accepted.asset`) is one the tool accepts;
   - payee and exact price in that token;
   - the payer is an account (`00` tag), the signature's algorithm tag equals
     the public key's, and the public key belongs to the payer (casper-x402
     1.0.0 verifies authorizations that break these rules, but they always
     revert on-chain);
   - it stays valid long enough: `facilitatorMs` + `upstreamMs` (with
     `settleBeforeExecute`, the upstream ping before the settlement instead:
     at most 5 s) + 30 s for the settle transaction, + 5 s when the gateway
     preflights hosted-facilitator payments;
   - this `(payer, nonce)` was never presented before, in any of the
     gateway's tokens. Replays are refused, also across restarts.

   Then the facilitator of that token verifies it, and the gateway appends a
   write-ahead record of the authorization (with its token) to the receipt
   log before anything runs. If that write fails the call is refused (503,
   nothing charged).
3. Default mode: the tool runs, then the payment settles. Buyers pay only for
   successful calls. With `settleBeforeExecute: true` the payment settles
   first and the tool runs only once it is final; use it for tools with side
   effects or that buy from other paid tools. A tool that fails after
   settlement is not refunded (the receipt notes it). x402's own
   settle-before-handler flows (`extra.paymentFlow` `upfront` or `escrow`)
   are refused: x402 would settle before the gateway's checks and write-ahead
   record. Use `settleBeforeExecute` instead. A facilitator whose `/supported`
   answer asks for such a flow (its kind's `extra.paymentFlow`, through the
   `paymentFlow` extension), or for an asset transfer method
   (`assetTransferMethod`), would make x402 refuse every paid call in its
   assets, so the gateway refuses to start instead, with an error that names
   the facilitator, the asset and the advertised flow. Nothing is verified,
   settled or run.
4. Settlement outcomes:
   - settled: the result, with `_meta.cascet.paymentId` and the
     `X-CASCET-PAYMENT-ID` / `PAYMENT-RESPONSE` headers;
   - failed: HTTP 402, JSON-RPC `-32002`, no tool result;
   - unknown (facilitator timeout, broken connection, 5xx without verdict,
     casper-x402 losing track of a submitted transfer, or a failure answer
     that carries a transaction hash): JSON-RPC `-32003`, receipt status
     `unknown`. Do not pay again for that call; reconcile the receipt
     on-chain.

   x402 settles a second time when the facilitator reports the settlement as
   pending (`settlement_pending` with a transaction hash: broadcast, not seen
   executing yet), and keeps only the second answer. If that retry gets no
   verdict naming a transaction (rate limited, shutting down, a proxy error,
   a timeout), the gateway keeps the first answer's hash: the receipt is
   `unknown` with that `txHash`, never `failed`. Both settle calls together
   get one `settleMs` (the facilitator's `timeoutMs` when set).

A priced tool without a matching payment route, or a verified payment whose
amount, payee, asset or network differs from the configuration (or whose
token differs from the one the gateway checked locally), is refused (fail
closed). Every 402 carries the `PAYMENT-REQUIRED` header and the decoded
challenge in `error.data`. When verified work ends before settlement (the
tool threw or returned an error, the gateway refused the verified payment,
or the upstream was gone before a settle-first call), the gateway tells x402
through its cancellation dispatcher; the `exact` scheme moves nothing then.

## Settlement preemption

Anyone can submit a signed authorization. If someone else executes it before
the gateway's facilitator does, the facilitator's settle fails although the
seller was paid. When `settlement.nodeUrl` (or `anchoring.nodeUrl`) is set,
the gateway then reads the events of the token the payment was in and looks
for `AuthorizationUsed(payer, nonce)` directly followed by
`Transfer(payer → payTo, price)`. A used nonce alone is never taken as
payment: the payer can cancel it or spend it on another authorization. Both
token styles write this pair (checked on CasCet's token and on testnet
Wrapped CSPR).

- Exact authorization found: delivered as settled by a third party when
  `acceptThirdPartySettlement` is on, otherwise recorded as `unknown`. The
  events do not say which transaction executed it: when the facilitator had
  reported a transfer of its own for the payment as pending, the receipt
  keeps that `txHash`, noted as possibly the one that paid. A transfer it
  reported as reverted never is (another transaction used the nonce first):
  a settled receipt then has no `txHash`, and its note names the reverted
  transaction.
  Leave it off when several gateways share this `payTo` without sharing one
  facilitator nonce cache: a buyer could present one authorization to each.
- Nonce canceled by the payer: failed.
- Nonce used without the matching transfer right after it: noted on the
  receipt, but an `unknown` outcome stays `unknown`. That reading depends on
  the token's event layout; a token upgrade that reordered the events would
  otherwise turn the facilitator's own transfer into a "failure" and invite
  the buyer to pay twice.

## Operations

- `GET /health`: `ok`, `degraded` (anchoring paused) or `unavailable` (HTTP 503
  while the upstream is down). Includes upstream state, tool counts and
  anchoring circuit state.
- The upstream is supervised: when it exits, or stops answering (it is pinged
  every 30 s, and 3 connection-level failures of pings or tool calls in a row
  count as lost, which also covers a remote http upstream), the gateway answers
  503 (no 402 challenges for calls that cannot run), reports
  `server-offline`, and reconnects with backoff. If it cannot,
  `startGateway`'s `onFatal` runs (default: close and set exit code 1 so a
  supervisor restarts the process).
- Shutdown (`close()`, SIGINT/SIGTERM): new calls get 503 and calls in flight
  may finish settling and writing their receipts, for at most the longest
  paid call (see the buyer timeouts above: 165 s with the defaults, up to
  190 s with a node configured and a tool that settles before it runs). The
  gateway logs this bound at start-up (`on shutdown, calls in flight get up
  to 165 s to finish`) and exposes it as `drainTimeoutMs`. Give the process
  supervisor a stop timeout at least that long (systemd `TimeoutStopSec`,
  Docker `stop_grace_period`). Under `cascet wrap` or the gateway's own bin,
  a repeat of the signal within 2 s (`REPEAT_SIGNAL_WINDOW_MS`) is the same
  stop request: under npx, one Ctrl-C or one systemd stop reaches the gateway
  twice, from the process group and forwarded by npm. A signal sent at least
  2 s later exits at once (code 1), and an upstream lost for good closes the
  gateway and exits 1 so the supervisor restarts it.
  `gatewayProcessHooks()` gives an embedding process the same handling. For a
  systemd service, set `KillMode=mixed`, so only the main process gets the
  stop signal (neither npm's forwarded copy nor a stdio upstream that
  receives it then cuts the drain), and run an installed exact version
  (`npm i -g @cascet/cli@0.1.2`, then the `cascet wrap` it installs in
  `ExecStart=`) rather than npx.
- `cascet wrap` prints at start-up what each tool costs in each token it
  accepts, such as `get_price: $0.01 = 5.85 WCSPR (5850000000 raw) at 585
  tokens/USD`. For a token settled by a facilitator other than the hosted
  one, whose fee payer (on your side) pays the gas of every settle, it warns
  about each tool priced below that gas (see `EXPECTED_SETTLE_FEE_MOTES_BY_STYLE`
  in `@cascet/core`), valuing prices in CSPR at the `tokensPerUsd` of an
  official Wrapped CSPR asset of the config.
- Browser requests carrying an `Origin` that is not allowlisted get HTTP 403.
- `GET /receipts`: off unless `receipts.expose` is `"token"` (see *Receipts
  and privacy* below).
- `GET /pricing` (`assets`, each with the `tokensPerUsd` its USD prices
  convert at, and per tool its `accepts`:
  token id, symbol, package hash, raw amount, authorization style). As on
  single-token gateways, the top-level `asset` is the preferred (first) token
  and each tool's `amountRaw` is in that token; a tool that does not accept
  it has no `amountRaw` (its amounts are in `accepts`).
  `GET /.well-known/x402.json` (one `accepts` entry per token, with its
  `extra`).
- `POST /tools/<name>`, the `resource` of each discovery item: for plain x402
  HTTP clients. The JSON body (or none) is the tool's arguments, and the call
  runs exactly like a JSON-RPC `tools/call` on `/mcp`: the same 402 challenge,
  payment headers and JSON-RPC answer.
- Receipts are appended to `.cascet/<name>.receipts.jsonl`; status is
  `settled`, `failed` or `unknown`, with the verified payer and the
  authorization nonce. The gateway creates the log readable by its owner
  only (the folder 0700, the file 0600), and at start-up sets a log that an
  older gateway left open to other users to 0600, with a log line. The same log holds the write-ahead authorization
  records (`"kind": "authorization"`). If a receipt cannot be written after
  the payment settled, the buyer still gets the result and the receipt is
  kept in memory (`GET /receipts`); the error is logged.

### Receipts and privacy

A receipt names the payer, the tool, the amount, the time and the
authorization nonce. The token transfer is public on-chain anyway, but
who bought which tool, when and how often is not: a public `GET /receipts`
would publish every buyer's purchase history. So it is off by default and
answers 404. To read the receipts over HTTP (a dashboard, the numbers for a
report), turn it on for the bearer of a secret:

```json
{ "receipts": { "expose": "token" } }
```

```sh
export CASCET_RECEIPTS_TOKEN=$(openssl rand -hex 32)   # in the gateway's environment, never in the config
curl -H "Authorization: Bearer $CASCET_RECEIPTS_TOKEN" http://127.0.0.1:4402/receipts
```

The gateway refuses to start with `"token"` when `CASCET_RECEIPTS_TOKEN` is
unset or shorter than 32 characters, compares the token in constant time,
answers any other request with 401, and logs only whether the route is on.
The receipt log on disk (`.cascet/<name>.receipts.jsonl`) holds the same data
whatever this setting says. The gateway keeps it to its owner (0600), and
restricts an older log that others can read at start-up; keep its backups and
copies as private. On-chain anchoring
(`anchoring`) writes each settled receipt to a public chain for good, so turn
it on only when that is what you and your buyers want.
