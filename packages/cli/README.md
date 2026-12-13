# @cascet/cli

**Let your AI agent pay, without losing control.**

Pay-per-call MCP tools on [Casper](https://casper.network) over [x402](https://www.x402.org),
within spending limits you set: which sellers, which tokens, how much per call and how much
per bridge run.

The CLI for [CasCet](https://cascet.vercel.app). `cascet connect` lets any MCP host answer
`402` challenges automatically, but only for the sellers and tokens you allow and within your
limits: a payment request outside them is refused before anything is signed. `cascet wrap`
puts a paywall in front of an MCP server, so agents pay per tool call.

```bash
npx -y @cascet/cli@0.1.2 connect <url>              # stdio bridge: let any MCP host pay, within your limits
npx -y @cascet/cli@0.1.2 init                       # write a starter cascet.config.json (Casper Testnet)
npx -y @cascet/cli@0.1.2 account-hash <public-key>  # the payTo value for a Casper public key
npx -y @cascet/cli@0.1.2 wrap                       # put a paywall in front of your MCP server (no code changes)
```

Pin an exact version, as above, and raise it on purpose: without a version, npx
can run any published release, and 0.1.0 is unsupported and ignores the allowlists and caps.
Installing globally (`npm i -g @cascet/cli@0.1.2`) exposes the command as `cascet`.

This README describes version 0.1.2, which needs Node.js 22.12 or newer. The
[changelog](https://github.com/mericcintosun/CasCet/blob/main/CHANGELOG.md) lists
every change since 0.1.1 and what to do when you upgrade.

## Commands

### `cascet connect <gateway-mcp-url>`
A stdio ⇄ paid-HTTP bridge for MCP hosts (Claude Code, Claude Desktop, Cursor). It
forwards JSON-RPC to a CasCet gateway and pays each `tools/call` challenge within
the limits below. Nothing else is ever paid for.

**Spending controls are mandatory.** `connect` refuses to start unless you pin the
sellers and tokens you intend to pay and set both budgets:

```bash
CASCET_KEY_PATH=/absolute/path/agent.pem \
CASCET_ALLOWED_PAYTO=00<seller account hash> \
CASCET_ALLOWED_ASSETS=hash-<token package hash> \
CASCET_MAX_PER_CALL=1000000000 \
CASCET_MAX_SESSION=5000000000 \
npx -y @cascet/cli@0.1.2 connect http://localhost:4402/mcp
```

The same in an MCP host config:

```json
{
  "mcpServers": {
    "cascet": {
      "command": "npx",
      "args": ["-y", "@cascet/cli@0.1.2", "connect", "https://gateway.example.com/mcp"],
      "env": {
        "CASCET_KEY_PATH": "/absolute/path/agent.pem",
        "CASCET_ALLOWED_PAYTO": "00<seller account hash>",
        "CASCET_ALLOWED_ASSETS": "hash-<token package hash>",
        "CASCET_MAX_PER_CALL": "1000000000",
        "CASCET_MAX_SESSION": "5000000000"
      }
    }
  }
}
```

| Env var | Meaning |
|---|---|
| `CASCET_KEY_PATH` | PEM private key of the paying wallet (required). Use an absolute path outside your projects: MCP hosts start the bridge from an unpredictable working directory, and see [Keep the key away from the agent](#keep-the-key-away-from-the-agent). |
| `CASCET_KEY_ALGO` | `ed25519` (default) or `secp256k1`. |
| `CASCET_NETWORK` | Comma-separated CAIP-2 networks to pay on. Default `casper:casper-test`; add `casper:casper` to pay on mainnet. A `402` for any other network is refused. |
| `CASCET_ALLOWED_PAYTO` | Comma-separated payees to pay: account hashes (`00…` or `account-hash-…`). A contract package (`hash-…`) is rejected: CasCet's self-hosted facilitator refuses contract-package payees, and `@make-software/casper-x402` 1.0.0 facilitators credit such a payment to an account nobody controls. Required unless `--allow-any-seller`. |
| `CASCET_ALLOWED_ASSETS` | Comma-separated CEP-18 package hashes to pay in. Required unless `--allow-any-seller`. |
| `CASCET_MAX_PER_CALL` | Largest single payment, in raw token units. Required unless `--allow-unlimited-budget`. |
| `CASCET_MAX_SESSION` | Total per token for one bridge run, in raw token units: it starts again when the bridge restarts. Required unless `--allow-unlimited-budget`. |
| `CASCET_PREFER_STYLES` | Optional. Comma-separated authorization styles in order of preference, used when a gateway offers several tokens: `cep3009-value` (CEP-3009 tokens such as Wrapped CSPR) and `legacy-amount` (CX402, CasCet test token). It only orders the options your allowlists and budgets accept, never makes another one payable. Without it the gateway's order decides. CasCet's x402 tokens and Wrapped CSPR rank by the style they are known to have, whatever the gateway labels them. |
| `CASCET_TIMEOUT_MS` | Deadline per call in ms, default `200000`. A paid call includes the on-chain settlement, which can take a minute or more, and a call that times out after its payment was sent may still settle, so keep this above the gateway's own tool and settlement timeouts. |
| `CASCET_TOOL_PINS` | Tool pin file, default `~/.cascet/tool-pins.json`. |
| `CASCET_ALLOW_ANY_SELLER=1` | Same as `--allow-any-seller`. |
| `CASCET_ALLOW_UNLIMITED_BUDGET=1` | Same as `--allow-unlimited-budget`. |

| Flag | Meaning |
|---|---|
| `--allow-any-seller` | Start without the payee/token allowlists. Not recommended: a hostile or MITM'd gateway can then name any payee or token. |
| `--allow-unlimited-budget` | Start without the per-call/per-run limits. Not recommended. |
| `--accept-tool-changes=<sha256>[,<sha256>...]` | Pin the reviewed tool definitions (or gateway instructions) with these digests, as printed in the quarantine warning (see below). Every other change stays quarantined. A bare `--accept-tool-changes` is refused. |

Amounts are whole numbers of raw token units (`1000000000` = 1 token with 9
decimals). The total per run (`CASCET_MAX_SESSION`) applies per token and counts
signed authorizations; a "session" is one run of the bridge, so the total starts
again when the bridge restarts. Every `402` is also checked field by field (strict
amounts, an authorization window of at most 15 minutes, account-hash payees, a known
authorization style, the token's EIP-712 name and version), redirects are never
followed, and oversized responses (a `402` body over 64 KiB, any other over 16 MiB)
are refused. Plain `http://` is only accepted on loopback. When a gateway offers
several tokens, the bridge pays the first one these checks accept (or the first of
your `CASCET_PREFER_STYLES`), and refuses, naming each reason, when none passes.

To pay on Casper Mainnet, add `casper:casper` to `CASCET_NETWORK` and allow the
official Wrapped CSPR (9 decimals):
`CASCET_ALLOWED_ASSETS=hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6`.

Size the caps for the token you pay in. They are raw units, and Wrapped CSPR has
9 decimals, so the example caps above allow 1 WCSPR per call and 5 per run. At 673
WCSPR per USD (the CSPR price of 2026-12-11) a $0.01 call costs 6730000000 raw, and
a per-call cap of 1000000000 refuses it. Set `CASCET_MAX_PER_CALL` to the highest
price you accept and `CASCET_MAX_SESSION` to what one run may spend, for example
`CASCET_MAX_PER_CALL=10000000000` (10 WCSPR) and `CASCET_MAX_SESSION=100000000000`
(100 WCSPR). A refused payment names its price (`price 6730000000 exceeds the
per-call budget 1000000000`), so you can raise a cap on purpose.

**What the limits protect against, in three lines.**

- They stop a hostile or compromised seller or gateway, a tool definition that changed after you approved it, and a runaway loop.
- They cannot stop anything that runs as your OS user: a coding agent with file or shell tools can read the key and sign outside the bridge, or raise its own limits.
- So when a coding agent works on the same machine, run `cascet connect` as a separate OS user or in a container, and keep the key's balance small.

The limits are enforced by the bridge on your machine, not by a contract, and the
total per run starts again when the bridge restarts. The hard ceiling is the token
balance of the key, so fund it with only what you are willing to spend.

#### Keep the key away from the agent
Store the PEM outside every project folder, for example `~/.cascet/agent.pem`, readable
only by you (`chmod 600`). At start-up `connect` prints a warning, and still starts,
when:

- `CASCET_KEY_PATH` is inside the current working directory or a folder below it (symbolic links are followed both ways), where a coding agent's file reads or a commit can reach it. A working directory that is `/` (MCP hosts may start servers there), your home folder or a folder above it is not checked;
- group or others can open the key file. The warning prints the `chmod 600` to run, with the path quoted when it needs it.

In a coding agent's permission settings, deny reads of the key's folder, and do not
rely on ignore files such as `.gitignore` or `.cursorignore` to hide it.

**Tool pinning (tool-poisoning defense).** On first contact with a gateway, the
bridge records a sha256 of every tool definition it serves (name, title,
description, schemas, annotations) and of the gateway's `initialize` instructions in
the pin file. If a tool later changes, or a new tool appears, the bridge prints the
full new definition and its sha256 to stderr, withholds it from the model, and
refuses to call or pay for it; changed or new instructions are withheld the same
way. The model is only told to ask you to review the `cascet connect` log.

A price change alone does not count as a change. A CasCet gateway ends each paid
tool's description with a price note, such as
`[PAID: $0.01 per call via x402/Casper]`. When exactly that note ends the
description, the pin leaves its price out, so a seller can reprice a tool without
a quarantine. The price is still checked against your limits on every call.
A gateway whose config sets `buyerHelpUrl` names a page in the note, as in
`[PAID: $0.01 per call via x402/Casper. Pay with cascet connect: https://docs.example.com/pay]`.
The model reads that URL like the rest of the description, so it stays in the pin:
a new or changed URL is quarantined like any other change, except CasCet's own page
(`https://cascet.vercel.app/connect`), which counts as no URL. Any other change to
the description, including text that only looks like that note or sits anywhere
else, is quarantined. A 0.1.1 bridge pins the whole description, price included.

To accept a change, read the full text in the log, then restart `connect` with the
exact flag the warning prints, e.g. `--accept-tool-changes=3f2a…` (several digests are
comma-separated). Only the definitions with those digests are pinned. Any other
change, including a later change to the same tool, stays quarantined even while the
flag is still in your MCP host config, so you can remove the flag once the new pins
are saved. `connect` refuses to start when the pin file cannot be read or its
directory cannot be written.

The pin file keeps the format of 0.1.1, so bridges of both versions can share it:
each pin stores the definition as the gateway served it and that definition's
digest, which a 0.1.1 bridge compares, and a 0.1.2 bridge computes the digest
without the price from the stored definition. For a paid tool the two versions
print different digests, so accept a change with the digest that the bridge you
restart printed.

**Team mode (testnet preview).** Off unless you set the first three of these
variables; with only one or two of them, `connect` refuses to start.

| Env var | Meaning |
|---|---|
| `CASCET_TEAM_URL` | Address of the team's control panel, a CasCet Cloud service (`https://`; plain `http://` only on loopback). |
| `CASCET_TEAM_ID` | The team's id. |
| `CASCET_TEAM_KEYS` | Comma-separated public keys of the team admins you trust to sign the team's policy. |
| `CASCET_TEAM_DIR` | Optional. Folder for the bridge's team state: the policy it accepted, the day and month totals, reports waiting to be sent. Default `~/.cascet/team`. |
| `CASCET_TEAM_MIN_VERSION` | Optional. Refuse a policy older than this version, even on a fresh install. |
| `CASCET_TEAM_STRICT=1` | Optional. Only the keys in `CASCET_TEAM_KEYS` may sign a policy. Without it, the admins named by a policy the bridge already accepted may sign the next one. |

In team mode the bridge also checks every payment against the team's signed
policy, after your own limits. The policy can only make those limits stricter:
it adds day and month caps and an approval step for larger payments. When the
policy or the team's status cannot be checked, nothing is paid. The bridge
reports each payment it signs to the panel, and the default `CASCET_TIMEOUT_MS`
grows by 3 s, to `203000`. CasCet Cloud is not open: its plans are not on sale.

### `cascet init [name]`
Writes a starter `cascet.config.json` for Casper Testnet and prints the next steps.
Every command in them runs the published CLI at exactly the version you ran. `init`
never overwrites an existing `cascet.config.json`.

`cascet init --network mainnet` (or `--network=mainnet`) writes a template for Casper
Mainnet instead; `--network testnet` is the default.

**Testnet (the default).**

- **`payTo`** is the payee's **account hash** (`"00"` + 64 hex, or `account-hash-<hex>`).
  It is **not** a public key: a public key passes x402's address check, but the
  payment would be credited to an account nobody controls. Get the value with
  `cascet account-hash <public-key>`. `cascet wrap` refuses a public key or the
  template placeholder.
- **Do not use a contract package** (`hash-<hex>`, e.g. a RevenueSplit) as `payTo`
  yet. The config schema accepts it, but CasCet's self-hosted facilitator refuses
  contract-package payees, facilitators built on `@make-software/casper-x402`
  1.0.0 settle every payTo as an account hash (so that revenue would be credited
  to an account nobody controls), and CasCet buyers refuse to pay a
  contract-package payee. `cascet wrap` warns about it, and the gateway then
  refuses to start.
- **`facilitator.url`** points at CasCet's **self-hosted facilitator**
  (`http://127.0.0.1:4501`), and `asset` at CX402 (CasCet test token), CasCet's
  testnet x402 token. Its symbol is `CX402`; its EIP-712 name stays
  `"CasCet X402 Token"`, as on-chain. Start the facilitator from a CasCet checkout:
  ```bash
  pnpm install && pnpm build
  CASCET_FACILITATOR_KEY=/absolute/path/fee-payer.pem CASCET_SELLER_ACCOUNT_HASH=<your payTo> \
    pnpm --filter @cascet/e2e facilitator
  ```
  The fee-payer key pays the CSPR gas of every settlement; keep it separate from
  your `payTo` account.

**Mainnet (`--network mainnet`).** Buyers pay in the official Wrapped CSPR
(1 WCSPR = 1 CSPR), and every payment is a mainnet transfer.
As of 2026-12-11 no official Wrapped CSPR payment has settled on mainnet through
CasCet. Start with your smallest price, and ask buyers to start with small caps. No
CasCet checkout and no fee-payer key are needed:

- **`asset`** is the official Wrapped CSPR,
  `hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6`
  (`"authorization": "cep3009-value"`), with its EIP-712 domain: the name
  `"Wrapped CSPR"`, read on-chain on 2026-12-11, and the version `"1"` that testnet
  Wrapped CSPR signs with (the two contracts run the same code).
- **`facilitator`** is the hosted facilitator, `https://x402-facilitator.cspr.cloud`,
  with `"apiKey": "${CSPR_CLOUD_TOKEN}"`: set `CSPR_CLOUD_TOKEN` to your CSPR.cloud
  access token where the gateway runs, so the token never sits in the file. The
  gateway reads it when it starts, and does not start while it is unset or empty.
- **`settlement.nodeUrl`** is `https://node.mainnet.casper.network/rpc`, so the
  gateway checks each payment on-chain before the facilitator verifies it.
- **`payTo`** and **`publicUrl`** are placeholders that `cascet wrap` refuses: your
  account hash, and the HTTPS origin buyers reach the gateway at (for example behind
  Caddy; the gateway itself listens on `127.0.0.1`).
- **There is no `tokensPerUsd`**: add it to `asset` yourself; `cascet wrap` refuses a
  `casper:casper` asset without one. It is how many WCSPR make 1 USD, so 1 / the CSPR
  price in USD (1 WCSPR = 1 CSPR): about 667 at $0.0015 per CSPR. Re-rate it when the
  CSPR price moves (for example by 15%) and restart the gateway.

[`examples/wrap-third-party/cascet.mainnet-wcspr.config.json`](https://github.com/mericcintosun/CasCet/blob/main/examples/wrap-third-party/cascet.mainnet-wcspr.config.json)
is the same setup in front of a third-party MCP server. Like the template it has no
`tokensPerUsd`, so `cascet wrap` refuses it until you set your rate.

**Which facilitator settles which token.** The hosted facilitator
(`https://x402-facilitator.cspr.cloud`, needs a CSPR.cloud access token in
`facilitator.apiKey`) only settles CEP-3009 tokens whose `transfer_with_authorization`
takes `value`, such as the official Wrapped CSPR (testnet
`hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e`, mainnet
`hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6`). CX402,
CasCet's own x402 token, takes `amount`, so it only settles through the self-hosted
facilitator: a config that pairs the hosted facilitator with a `legacy-amount` token
(CX402, or any asset marked `"authorization": "legacy-amount"`) is refused, and
`cascet wrap` exits with that error. With any other token that is not known to be
CEP-3009, `cascet wrap` only warns.

With the hosted facilitator, also set `settlement.nodeUrl` to a Casper node. The
gateway then checks each payment on-chain before the facilitator verifies it:
unused nonce, token style and name, and the payer's balance once payments in
flight are counted. On `casper:casper` the config is refused without a node
(`settlement.nodeUrl` or `anchoring.nodeUrl`). On testnet the gateway only warns
at start-up, and an unfunded payment runs its tool while its settle reverts.

### `cascet account-hash <public-key>`
Prints the `payTo` value (`"00"` + account hash) for an ed25519 (`01…`) or secp256k1
(`02…`) public key. Only the value goes to stdout, so it can be captured in a script.
Sellers put it in `payTo`; buyers put the seller's value in `CASCET_ALLOWED_PAYTO`.

### `cascet wrap [config]`
Validates the config (default `./cascet.config.json`) and starts the paid gateway. It
fronts your upstream MCP server, advertises each tool's price in `tools/list` and runs
the x402 flow on `tools/call`. It also serves a catalog of its paid tools at
`/.well-known/x402.json`, in the x402 Bazaar item format (no Casper facilitator indexes
it yet). Config errors are reported per field, without a stack trace
(`CASCET_DEBUG=1` shows it), and stop `wrap`; a `legacy-amount` token settled by the
hosted facilitator is one of them. A hosted facilitator paired with another token
that is not known to be CEP-3009 prints a warning. A contract-package `payTo` prints
a warning, and then the gateway refuses to start.

At start-up `wrap` prints what each tool costs in each token, at that token's
`tokensPerUsd` (`echo: $0.01 = 6.73 WCSPR (6730000000 raw) at 673 tokens/USD`).
It warns when a price is below the gas of one settle in a token
that a facilitator other than the hosted one settles (that facilitator's fee payer
pays the gas), and when a config file that group or others can read holds a value
written out where a secret goes: a facilitator `apiKey`, an `upstream.headers`
value, or an `upstream.env` value whose name looks secret (it contains `KEY`,
`TOKEN`, `SECRET`, `PASS`, `AUTH`, `CRED`, `BEARER` or `COOKIE`). Write such a value
as a `${NAME}` reference to the gateway's environment instead. A facilitator
`apiKey` that plain http would carry to another host is refused.
`GET /receipts` is off unless `receipts.expose` is `"token"`, and the receipt log
on disk is readable by its owner only. The first SIGINT or SIGTERM lets calls in
flight finish. A repeat within 2 s is the same stop request (under npx, one Ctrl-C
or one systemd stop reaches the gateway twice); a signal sent at least 2 s later
exits at once. Every config field is in the
[gateway README](https://github.com/mericcintosun/CasCet/blob/main/packages/gateway/README.md).

To run `wrap` as a service, install an exact version once
(`npm i -g @cascet/cli@0.1.2`) and start the `cascet` command it installs, not npx.
Under systemd set `KillMode=mixed`, so only the main process gets the stop signal,
and `TimeoutStopSec` to at least the drain bound `wrap` prints at start-up.

Callers without a paying client learn how to pay: an unpaid call gets
`Payment required: pay per call with cascet connect. Setup: <url>`,
where the URL is `buyerHelpUrl` from the config, or `https://cascet.vercel.app/connect`
without one. Each paid tool's description ends with
`[PAID: <price> per call via x402/Casper]`, as in 0.1.1. With `buyerHelpUrl` set, it
ends with `[PAID: <price> per call via x402/Casper. Pay with cascet connect: <url>]`
instead: an `https://` URL with a lower-case host and no query or fragment. That
changes every paid tool's description, so buyers' bridges quarantine those tools
once (a 0.1.1 bridge even for CasCet's own page): set it when your buyers can
accept the change.

### `cascet cloud` and `cascet team` (testnet preview)
Commands for CasCet Cloud, CasCet's hosted service: hosted gateways for sellers,
a team control panel for buyers, and setup and support orders. CasCet Cloud is not
open: its plans are not on sale. `cascet cloud` signs in to a CasCet Cloud service
with a Casper key and manages an account there. `cascet team join` enrolls an
agent's key in a team, and `cascet team status` shows the team policy the bridge
would enforce. Both talk only to the address you give them (`--url=<origin>` or
`CASCET_CLOUD_URL` for `cascet cloud`, the panel URL for `cascet team`): there is
no default. Run either one without a subcommand to print its usage.

## How it works

MCP speaks JSON-RPC over one HTTP endpoint, so the gateway maps each priced tool to
a synthetic x402 route. On `tools/call` it returns `402 Payment Required` with the
price; the bridge checks it against your limits, signs a CEP-18
`transfer_with_authorization` (EIP-712) and retries; the gateway runs the tool and
settles through its facilitator. The payment goes straight from the buyer's key to
the seller's `payTo` account.

Networks: Casper Testnet (`casper:casper-test`) by default, Casper Mainnet
(`casper:casper`) when listed. CEP-18 payment token, `casper-eip-712` signatures.

## Links

- Site: <https://cascet.vercel.app>; set your limits and get the `connect` command at <https://cascet.vercel.app/connect>
- Source & docs: <https://github.com/mericcintosun/CasCet>
- x402-MCP spec: <https://github.com/mericcintosun/CasCet/blob/main/docs/x402-mcp-spec.md>

Apache-2.0 · CasCet started at the Casper Agentic Buildathon 2026.
