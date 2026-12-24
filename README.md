<div align="center">

<img src="apps/dashboard/public/logo.svg" alt="CasCet logo" width="64" height="64">

# CasCet

**Let your AI agent pay, without losing control.**

</div>

CasCet lets AI agents pay for MCP tools one call at a time on Casper, but only to the
sellers, in the tokens and up to the amounts their owner allows. Sellers put a per-call
price in front of an existing MCP server with no code changes.

**Status, December 2026:** Live on Casper testnet, with a public test gateway listed in
the official MCP Registry ([live checks](https://cascet.vercel.app/tools#public-test-gateway)).
Mainnet is not open yet and will start with invited design partners, paid in official Wrapped
CSPR. CasCet's own mainnet contracts are July 2026 demos: not in the payment path, not
audited ([SECURITY.md](SECURITY.md)).

[Casper Forward · Cohort 1](https://forward.casper.network/teams)

[![@cascet/cli on npm](https://img.shields.io/npm/v/%40cascet%2Fcli?label=%40cascet%2Fcli)](https://www.npmjs.com/package/@cascet/cli)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Test gateway status](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fcascet.vercel.app%2Fapi%2Fstatus&query=%24.overall&label=test%20gateway)](https://cascet.vercel.app/tools#public-test-gateway)
[![CI](https://github.com/mericcintosun/CasCet/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mericcintosun/CasCet/actions/workflows/ci.yml?query=branch%3Amain)

[Try it](#try-it-on-testnet) · [Set your limits](https://cascet.vercel.app/connect?preset=public-test) · [Paid tools](https://cascet.vercel.app/tools) · [Sell your tools](https://cascet.vercel.app/sell) · [Docs](docs/README.md) · [Security](SECURITY.md)

## Try it on testnet

See your limit refuse a payment before you fund anything. You need Node.js 22.12 or later and
Claude Code, on macOS or Linux (on Windows, use WSL). MCP, the Model Context Protocol, is
how AI apps such as Claude Code connect to tools.

**1. Make a throwaway key for your agent,** outside your projects. It needs no funds yet,
and the command prints its public key:

```sh
mkdir -p -m 700 ~/.cascet && node -e "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))" ~/.cascet/agent.pem
```

**2. Add the bridge to Claude Code.** The bridge is `cascet connect`, a small program that
your MCP host (here Claude Code) starts. It signs each payment, but only within your limits.
This command sets all four: this seller, test Wrapped CSPR (WCSPR), at most 1 WCSPR per call
and 60 WCSPR per session.

```sh
claude mcp add cascet \
  -e CASCET_KEY_PATH=$HOME/.cascet/agent.pem \
  -e CASCET_NETWORK=casper:casper-test \
  -e CASCET_ALLOWED_PAYTO=005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107 \
  -e CASCET_ALLOWED_ASSETS=3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e \
  -e CASCET_MAX_PER_CALL=1000000000 \
  -e CASCET_MAX_SESSION=60000000000 \
  -- npx -y @cascet/cli@0.1.2 connect https://cascet.mericcintosun.com/mcp
```

**3. Start `claude` in this folder** (restart it if it is already open), and ask: "What is
the CSPR price?" The tool costs 5.85 test WCSPR and your limit is 1 WCSPR per call, so the
bridge refuses. Nothing is signed.

To make a paid call, [request test tokens](https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml)
for the public key that step 1 printed. Then run `claude mcp remove cascet`, run step 2
again with `CASCET_MAX_PER_CALL=12000000000` (12 WCSPR), and ask again. Amounts are in the
token's smallest unit: 1000000000 = 1 WCSPR. `claude mcp add` saves the server for the
folder you run it in. For Cursor and other MCP hosts,
[the setup page](https://cascet.vercel.app/connect?preset=public-test) writes the same setup
as JSON, and the [buyer guide](docs/buyers.md) explains each step.

## Selling tools?

Put a per-call price in front of your MCP server with `cascet wrap`, no code changes.
**Design partners on mainnet:** free setup by the maintainer, help with
pricing, a feedback call every two weeks, and results published together with your OK.
[Become a design partner](https://cascet.vercel.app/sell#apply) · [Seller guide (testnet)](docs/sellers.md)

## How the limits work

`cascet connect` will not start without four limits, and it checks every payment
request against them before it signs:

| Limit | Setting | What is refused |
|---|---|---|
| Who the agent may pay | `CASCET_ALLOWED_PAYTO` | a request that names any other seller |
| In which token | `CASCET_ALLOWED_ASSETS` | a request to pay in any other token |
| How much per call | `CASCET_MAX_PER_CALL` | a price above it |
| How much per session | `CASCET_MAX_SESSION` | a payment that would take the session total for that token above it |

A session is one run of the bridge: it starts when your MCP host starts `cascet connect`
and ends when the host stops it.

When a rule fails the bridge does not sign, and the agent gets an error instead of a
charge (`payment refused: price 2000000000 exceeds the per-call budget 1000000000`).

What these limits are, and are not:

- They are enforced by the bridge on the buyer's machine, not by a contract.
- The session total counts signed authorizations and resets when the bridge restarts.
- The hard ceiling is the token balance of the key the agent uses, so fund it with
  only what you are willing to spend.
- They can be switched off on purpose (`--allow-any-seller`, `--allow-unlimited-budget`).

All settings are in [`packages/cli/README.md`](packages/cli/README.md), and
[the setup page](https://cascet.vercel.app/connect?preset=public-test) builds the command for
you.

Who the limits protect you from: a seller or gateway that asks for a higher price, another
payee or another token than you allowed; tool definitions that change after you first
connect (the bridge holds a changed tool back
[until you accept it](docs/buyers.md#when-a-tool-is-held-back)); and an agent stuck in a
loop. They do not protect you from an agent that can run commands as your OS user: it can
read the key file or edit its own limits. Keep the key out of its reach, as the
[buyer guide](docs/buyers.md#keep-the-key-away-from-the-agent) explains.

## How sellers get paid

- `cascet wrap` fronts your MCP server, a local process or a Streamable HTTP URL. You set
  a price in USD per tool. Tools you neither price nor list as free stay hidden.
- Buyers pay you per call, straight to your account (`payTo`). The buyer signs a
  `transfer_with_authorization`, a token transfer that someone else submits, and a
  facilitator settles it on Casper. A facilitator is the service that submits the signed
  payment to Casper and pays the network fee. CasCet is free, open-source software
  (Apache-2.0) and takes no fee. Payments go straight from the buyer to the seller.
- CasCet speaks x402 version 2 over HTTP. x402 is a protocol for paying per HTTP request. A
  gateway takes payments on `POST /mcp` and, for plain x402 clients, on
  `POST /tools/<tool name>`. x402's MCP transport (`_meta["x402/payment"]`) is not
  supported yet. Details: [Compatibility](docs/architecture.md#compatibility).
- Mainnet payments are planned in official Wrapped CSPR. csprUSD is still in development,
  with no confirmed mainnet launch date or timeline.
- On testnet today you need either a CasCet checkout with a funded fee-payer key
  (CasCet's self-hosted facilitator, which the public test gateway uses) or a CSPR.cloud
  access key (the hosted facilitator). Payments have settled both ways on testnet:
  [through CasCet's own facilitator](docs/onchain.md#payments-to-the-public-test-gateway-november-2026)
  and [through the hosted one](docs/onchain.md#payments-through-the-hosted-facilitator-december-2026).
  The [seller guide](docs/sellers.md) covers both.

## Docs

| You want to | Read |
|---|---|
| Let your agent pay | [Buyer guide](docs/buyers.md) |
| Sell your tools | [Seller guide (testnet)](docs/sellers.md) |
| See how the parts fit | [Architecture](docs/architecture.md) |
| See the plan | [Roadmap](docs/architecture.md#roadmap) |
| Run a facilitator | [CasCet's own facilitator on testnet](docs/sellers.md#run-the-self-hosted-facilitator) |
| Check the chain | [On-chain record](docs/onchain.md) |
| Find anything else | [Docs index](docs/README.md) |

## Contributing

How to build, test and open a pull request, and the maintainer demos, are in
[CONTRIBUTING.md](CONTRIBUTING.md). Questions and bug reports go to
[GitHub issues](https://github.com/mericcintosun/CasCet/issues).

## Security

CasCet has had an internal security review. It is not externally audited, and no external
audit is planned. Report a vulnerability privately, as [SECURITY.md](SECURITY.md) explains.

Official channels: this repository, the `@cascet` packages on npm (0.1.1 and later are
published with npm provenance; 0.1.0 is deprecated), [cascet.vercel.app](https://cascet.vercel.app),
the test gateway at `cascet.mericcintosun.com`, and [@cascet_app](https://x.com/cascet_app)
on X. CasCet has no Discord or Telegram community.

## License

[Apache-2.0](LICENSE). Third-party components are listed in [NOTICE](NOTICE).

---

Background: CasCet took
[2nd place in the Casper Agentic Buildathon 2026](https://dorahacks.io/hackathon/casper-agentic-buildathon-finals/winner).
