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
npx -y @cascet/cli@0.1.1 connect <url>              # stdio bridge: let any MCP host pay, within your limits
npx -y @cascet/cli@0.1.1 init                       # write a starter cascet.config.json (Casper Testnet)
npx -y @cascet/cli@0.1.1 init --network mainnet     # or one for mainnet, in the official Wrapped CSPR
npx -y @cascet/cli@0.1.1 account-hash <public-key>  # the payTo value for a Casper public key
npx -y @cascet/cli@0.1.1 wrap                       # put a paywall in front of your MCP server (no code changes)
```

Pin an exact version, as above, and raise it on purpose: an unpinned `npx @cascet/cli`
can run any published version, and 0.1.0 is unsupported and ignores the allowlists and caps.
Installing globally (`npm i -g @cascet/cli@0.1.1`) exposes the command as `cascet`.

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
npx -y @cascet/cli@0.1.1 connect http://localhost:4402/mcp
```

The same in an MCP host config:

```json
{
  "mcpServers": {
    "cascet": {
      "command": "npx",
      "args": ["-y", "@cascet/cli@0.1.1", "connect", "https://gateway.example.com/mcp"],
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
- group or others can open the key file. The warning prints the `chmod 600` to run.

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
tool's description with a price note, such as `[PAID: $0.01 per call via
x402/Casper. Pay with cascet connect: https://cascet.vercel.app/connect]`, and the
pin leaves out exactly that note at the very end of the description, so a seller
can reprice a tool without a quarantine. The price is still checked against your
limits on every call. Any other change to the description, including text that only
looks like that note or sits anywhere else, is quarantined.

To accept a change, read the full text in the log, then restart `connect` with the
exact flag the warning prints, e.g. `--accept-tool-changes=3f2a…` (several digests are
comma-separated). Only the definitions with those digests are pinned. Any other
change, including a later change to the same tool, stays quarantined even while the
flag is still in your MCP host config, so you can remove the flag once the new pins
are saved. `connect` refuses to start when the pin file cannot be read or its
directory cannot be written.

A pin file written by 0.1.1 or earlier keeps working: its pins are hashed again
without the price note when it is read, and it is saved in the new format the next
time a pin is saved. An older `connect` cannot read a file saved in the new format,
so upgrade every MCP host config that shares the file, or give each its own
`CASCET_TOOL_PINS`.

### `cascet init [name] [--network mainnet|testnet]`
Writes a starter `cascet.config.json` and prints the next steps. Every `npx` command
in them runs the published CLI at the exact version you ran (`npx -y @cascet/cli@<version>`).
`--network mainnet` also works as `--network=mainnet`; without it the template is for
Casper Testnet. `init` never overwrites an existing `cascet.config.json`.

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

**Mainnet (`--network mainnet`).** Buyers pay real funds, in the official Wrapped
CSPR. No CasCet checkout and no fee-payer key are needed:

- **`asset`** is the official Wrapped CSPR,
  `hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6`
  (`"authorization": "cep3009-value"`), with its EIP-712 domain: the name
  `"Wrapped CSPR"`, read on-chain on 2026-12-11, and the version `"1"` that testnet
  Wrapped CSPR signs with (the two contracts run the same code).
- **`facilitator`** is the hosted facilitator, `https://x402-facilitator.cspr.cloud`,
  with `"apiKey": "${CSPR_CLOUD_KEY}"`: set `CSPR_CLOUD_KEY` to your CSPR.cloud
  access key where the gateway runs, so the key never sits in the file. The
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
is the same setup in front of a third-party MCP server, with the rate of 2026-12-11
(673 WCSPR per USD) filled in: re-rate it before you use it.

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
`tokensPerUsd` (`echo: $0.01 = 6.73 WCSPR (6730000000 raw) at 673 tokens/USD`). It
warns when a price is below the gas of one settle in a token that a facilitator other
than the hosted one settles (that facilitator's fee payer pays the gas), and when a
config file that group or others can read holds a facilitator `apiKey` or an
`upstream.headers` value written out: write it as a `${NAME}` reference to the
gateway's environment instead.
`GET /receipts` is off unless `receipts.expose` is `"token"`. The first SIGINT or
SIGTERM lets calls in flight finish; a second one exits at once. Every config field
is in the [gateway README](https://github.com/mericcintosun/CasCet/blob/main/packages/gateway/README.md).

Callers without a paying client learn how to pay: each paid tool's description ends
with `[PAID: <price> per call via x402/Casper. Pay with cascet connect: <url>]`, and
an unpaid call gets `Payment required: pay per call with cascet connect. Setup: <url>`.
The URL is `buyerHelpUrl` in the config, `https://cascet.vercel.app/connect` by
default; to point callers at your own page, set an `https://` URL there with a
lower-case host and no query or fragment.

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
