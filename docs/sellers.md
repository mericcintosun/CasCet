# Seller guide (testnet)

This guide shows how to charge per call for an MCP server you run, with `cascet wrap` from
`@cascet/cli@0.1.2`. It is for Casper testnet. A payment can settle there in two ways, and
both work today:

- through CasCet's self-hosted facilitator, which the public test gateway runs on
  ([its payments from November 2026](onchain.md#payments-to-the-public-test-gateway-november-2026));
- through the hosted CSPR.cloud facilitator, in official Wrapped CSPR
  ([CasCet's first payments through it, December 2026](onchain.md#payments-through-the-hosted-facilitator-december-2026)).

Mainnet is not open yet and will start with invited design partners, paid in official
Wrapped CSPR: [become a design partner](https://cascet.vercel.app/sell#apply).

A few terms, explained once:

- **Gateway**: what `cascet wrap` starts. It is an HTTP server in front of your MCP server.
  It shows buyers only the tools you price or make free, asks for a payment on each paid
  call, and runs the tool.
- **Facilitator**: a service that checks a buyer's signed payment and submits it to Casper
  (settles it). It pays the network fee from its own account, the **fee payer**.
- **payTo**: your Casper account hash (`00` + 64 hex), the account buyers pay. It only
  receives; the gateway never needs its private key.
- **Raw units**: a token's smallest unit. Both testnet tokens below have 9 decimals, so
  1 token = 1000000000 raw units.

CasCet is free, open-source software (Apache-2.0) and takes no fee. Payments go straight
from the buyer to the seller.

## What you need

- Node.js 22.12 or later (CI tests Node 24), on macOS or Linux (on Windows, use WSL).
- Your account hash: `npx -y @cascet/cli@0.1.2 account-hash <your public key>` prints it.
  No key yet? Make one with the command in the [buyer guide](buyers.md#make-a-key), with
  another file name, such as `~/.cascet/seller.pem`. Keep that file: it controls the money
  you receive.
- An MCP server to wrap: a program that speaks MCP over stdio, or a Streamable HTTP URL.
- A facilitator. There are two, and they settle different tokens:

| Facilitator | What you need | Settles |
|---|---|---|
| Hosted by CSPR.cloud, `https://x402-facilitator.cspr.cloud` | a CSPR.cloud access key; it pays the network fees | official Wrapped CSPR only (tokens whose `transfer_with_authorization` takes `value`) |
| CasCet's own, self-hosted, `http://127.0.0.1:4501` | a CasCet checkout, and a fee-payer key you fund with testnet CSPR | official Wrapped CSPR and CX402 (CasCet test token) |

The public test gateway uses CasCet's own facilitator.

The two testnet tokens:

| Token | Contract package hash |
|---|---|
| Official Wrapped CSPR (WCSPR) | `3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e` |
| CX402 (CasCet test token) | `cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3` |

## Start from the template

```sh
npx -y @cascet/cli@0.1.2 init my-paid-mcp
```

This writes `cascet.config.json` and prints the next steps. Know what the template assumes:

- It is paid in CX402 (CasCet test token) and settles through CasCet's self-hosted
  facilitator. So it needs a CasCet checkout and a funded fee-payer key, as shown below.
- It labels the token `CX402` (`asset.symbol`), the label that buyers and your receipts
  show. On chain the token's symbol reads `WCSPR`, but it is not Wrapped CSPR.
- Its `payTo` is a placeholder. `cascet wrap` will not start until you put your account
  hash there.

To be paid in official Wrapped CSPR through the hosted facilitator instead, start from
[`examples/wrap-third-party/cascet.wcspr.config.json`](../examples/wrap-third-party/cascet.wcspr.config.json)
and read [its notes](../examples/wrap-third-party/README.md#variant-wrapped-cspr-through-the-hosted-facilitator).
The access key goes in `facilitator.apiKey`. Write it there as a reference,
`"${CSPR_CLOUD_TOKEN}"`, and set `CSPR_CLOUD_TOKEN` in the gateway's environment: the gateway
reads it when it starts, so the key never sits in the file. Keep `settlement.nodeUrl` set:
the gateway reads a Casper node to check each payment before the hosted facilitator verifies
it.

When you test on your own computer with version 0.1.2, point your test buyer at
`http://localhost:4411/mcp` (4411 is the port in the example file). Do not use the address
the gateway prints when it starts, `http://127.0.0.1:4411/mcp`. Every payment repeats the
address the buyer used, and the firewall in front of the hosted facilitator refuses one that
contains an IP address. The call then fails with an error that mentions `HTTP 403`, and
nothing is charged. A gateway whose `publicUrl` has a domain name is not affected.

## Run the self-hosted facilitator

You need git and pnpm 10 (`corepack enable` sets up the version the repository pins). Use a
fee-payer key that is not your payTo account. To make one, run the key command from the
[buyer guide](buyers.md#make-a-key) with another file name, such as
`~/.cascet/fee-payer.pem`:

```sh
git clone https://github.com/mericcintosun/CasCet.git && cd CasCet
pnpm install && pnpm build
CASCET_FACILITATOR_KEY=/absolute/path/fee-payer.pem \
CASCET_SELLER_ACCOUNT_HASH=<your payTo> \
CASCET_FACILITATOR_STATE_FILE=/absolute/path/facilitator-state.json \
  pnpm --filter @cascet/e2e facilitator
```

- Fund the fee-payer account with testnet CSPR, for example from the
  [testnet faucet](https://testnet.cspr.live/tools/faucet). It pays the gas of every settle.
- It settles only to the accounts in `CASCET_SELLER_ACCOUNT_HASH`, and by default only
  CX402. To settle official Wrapped CSPR as well, add
  `CASCET_ALLOWED_ASSETS=hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3,hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e`.
- The state file records every payment it has submitted, so a restart never submits one
  twice. Keep it on disk that survives restarts.
- By default it listens on 127.0.0.1 only and spends at most 500 CSPR of gas a day.
  Every setting is described in
  [`tools/e2e/src/facilitator-env.ts`](../tools/e2e/src/facilitator-env.ts) and, for
  mainnet operation, in [facilitator operations](mainnet-readiness.md#3-facilitator-operations-mainnet).

## Wrap your server

`upstream` says where your MCP server is:

- **A local program (stdio).** `"upstream": { "type": "stdio", "command": "node", "args": ["./server.js"], "env": { "API_KEY": "${API_KEY}" } }`.
  The gateway does not pass its own environment on. Your server sees only a minimal set
  (`HOME`, `LOGNAME`, `PATH`, `SHELL`, `TERM`, `USER`) plus what you list in `env`.
- **A Streamable HTTP URL.** `"upstream": { "type": "http", "url": "https://example.com/mcp" }`.
  For a remote server that needs an API key, add
  `"headers": { "Authorization": "Bearer ${API_KEY}" }`. The gateway sends these headers only
  over `https://`, or over plain http to this machine.

A value written as `${NAME}`, in `env` or in `headers`, is read from the gateway's own
environment when it starts, so the secret never sits in the config file. The gateway does
not start while a variable you refer to is unset or empty.

Then price your tools under `pricing`:

```json
"pricing": {
  "tools": {
    "my_tool": { "price": "$0.01", "description": "What a buyer gets for one call" }
  },
  "freeTools": ["ping"]
}
```

- A tool you neither price nor list in `freeTools` is hidden from buyers and refused.
- `pricing.default` prices every other tool, and so shows every tool your server has,
  including ones you never meant to sell. Use it only when that is what you want.
- By default a paid tool runs first, and the payment settles only if the tool succeeds.
  Set `"settleBeforeExecute": true` on a tool with side effects: then the payment settles
  before it runs, and a failure after that is not refunded.

Start the gateway from the folder with `cascet.config.json`:

```sh
npx -y @cascet/cli@0.1.2 wrap
```

It listens on `127.0.0.1:4402` by default. For buyers on other machines, put it behind an
HTTPS reverse proxy, set `host` to the address the proxy reaches, and set `publicUrl` to
your public origin. Buyers' bridges refuse plain `http://` to a remote host.

A running gateway also serves `GET /health`, `GET /pricing` and its catalog at
`GET /.well-known/x402.json`. Each paid tool is also served at `POST /tools/<tool name>`
for plain x402 HTTP clients. `GET /receipts` is off unless you turn it on (see
[Receipts](#receipts)).

### If your server already charges

A server that already asks for payment itself, for example over x402 on another network, asks
the gateway to pay too. Paid calls then fail. The buyer is not charged, because the gateway
settles only after your tool has succeeded.

Let the gateway through with a key that only the gateway holds. Everyone else keeps paying
your server as before.

1. Make a key with `openssl rand -hex 32` and put it in the gateway's environment, here as
   `GATEWAY_KEY`.
2. Let the gateway send it with every request:
   `"headers": { "x-gateway-key": "${GATEWAY_KEY}" }` under `upstream`.
3. Give your server only the key's SHA-256 hash, which
   `printf %s "$GATEWAY_KEY" | openssl dgst -sha256` prints. The hash is not a secret: nobody
   can work out 32 random bytes from it.
4. In your server, skip your own payment check when the key arrives. In a Cloudflare Worker,
   or any server that gets a standard `Request`:

```js
const GATEWAY_KEY_SHA256 = "<the hash>";

async function isGateway(request) {
  const key = request.headers.get("x-gateway-key");
  if (!key) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === GATEWAY_KEY_SHA256;
}
```

Then buy one call of each paid tool yourself and read the answer. Leave `settleBeforeExecute`
off until that works: with it on, the buyer pays before your server answers, and a refusal is
not refunded. To shut the gateway out again, remove the hash from your server.

If your server sells API keys or credits instead, you need no code: send a key of your own in
`headers`, and the calls that come through the gateway use your credits.

## Pricing

You set prices in USD. Each token has a fixed rate in your config, `tokensPerUsd`, and the
gateway turns a price into raw units like this:

```
raw units = USD price × tokensPerUsd × 10^decimals
```

For example, the public test gateway charges $0.01 for `get_cspr_market_data` and uses
585 WCSPR per USD: 0.01 × 585 × 10^9 = 5850000000 raw units, or 5.85 WCSPR. If you leave
`tokensPerUsd` out, it is 50, a demo rate for testnet.

The rate is yours to set and to keep current. CasCet does not look up market prices. One
Wrapped CSPR is one CSPR wrapped, so for Wrapped CSPR, `tokensPerUsd` is 1 divided by
CSPR's price in USD. When that price moves, update `tokensPerUsd` and restart the gateway.

## How you get paid

The buyer signs a `transfer_with_authorization` for the exact price, to your payTo, in your
token. The facilitator submits it, and the token moves from the buyer's account to yours in
that one transaction. CasCet never holds the money. The facilitator cannot change the
amount or the payee, because the buyer's signature covers both.

Each settle is a Casper transaction, and the facilitator's fee payer pays its gas, not you
and not the buyer. Casper charges the transaction's gas limit and refunds 75% of the part
that was not used. CasCet's facilitator sets the limit at 2.5 CSPR for Wrapped CSPR and
4 CSPR for CX402 by default. In our testnet runs on the public test gateway, a Wrapped CSPR
settle used about 1.1 CSPR of gas and cost the fee payer about 1.5 CSPR. A CX402 settle cost
about 3 CSPR. Examples:
[a Wrapped CSPR settle](https://testnet.cspr.live/transaction/0ab12d2b0cc162531a097638045aee64483323e3d056f649487c3b273795cfbc)
and [a CX402 settle](https://testnet.cspr.live/transaction/9872b4744ce49fc5fec5b51ace7210b7615f2db23b01e89445fdf47ec5f7fd58).

## When you change a price

- Buyers cap what they pay per call and per session. If your new price is above a buyer's
  per-call cap, that buyer's bridge refuses to pay, and the agent gets an error.
- The gateway writes each tool's USD price into the tool's description, for example
  `[PAID: $0.01 per call via x402/Casper]`. Buyers' bridges remember every tool definition
  they have seen. A bridge on 0.1.2 or later leaves the price out of what it remembers, so
  a new USD price alone does not hold the tool back. A bridge on 0.1.1 remembers the whole
  description: it holds the tool back until the buyer reviews and accepts the new
  definition.
- A new `tokensPerUsd` changes the amount in tokens without changing the description, but
  buyers' per-call caps still apply.

So tell your buyers before you change a price, and point buyers on 0.1.1 to
[When a tool is held back](buyers.md#when-a-tool-is-held-back).

## Speed

In our testnet runs a paid call took 4 to 14 seconds at the gateway, from the paid request
to the answer. That time covers checking the payment, running the tool and settling on
chain. Free tools answer at the speed of your server.

## Receipts

The gateway keeps a log at `.cascet/<name>.receipts.jsonl` in the folder you start it from
(`<name>` is your config's `name` in lower case, with dashes for other characters). It holds
one JSON line per receipt, plus a record of each payment it accepted, which lets it refuse
the same payment again after a restart. A receipt records the tool, payer, payTo, amount,
token, USD price, transaction hash, status and latency. The gateway creates the log
readable by its owner only.

`GET /receipts` is off by default and answers 404. Receipts show which account paid for
which tool: transfers are public on chain anyway, but the tool names are not. To read
receipts over HTTP, set `"receipts": { "expose": "token" }` in the config and put a secret
of at least 32 characters in `CASCET_RECEIPTS_TOKEN` in the gateway's environment (for
example from `openssl rand -hex 32`). The gateway then answers only a request that sends
`Authorization: Bearer <that secret>`.

## Mainnet

Mainnet is not open yet and will start with invited design partners, paid in official
Wrapped CSPR. CasCet has not yet settled a payment in official Wrapped CSPR on mainnet.
csprUSD is still in development, with no confirmed mainnet launch date or timeline.
Design partners get free setup by the maintainer, help with pricing, a feedback call every
two weeks, and results published together with their OK.
[Become a design partner](https://cascet.vercel.app/sell#apply).
