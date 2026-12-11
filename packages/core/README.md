# @cascet/core

Shared config schema, types and constants for
[CasCet](https://github.com/mericcintosun/CasCet): agent payments for MCP tools
on Casper, under spending limits. MCP (Model Context Protocol) is the standard
way AI apps call outside tools. The other CasCet packages build on this one:

- [`@cascet/client`](https://www.npmjs.com/package/@cascet/client): the buyer
  side, which pays only within the limits you set;
- [`@cascet/gateway`](https://www.npmjs.com/package/@cascet/gateway): the
  seller side, a paywall in front of an MCP server;
- [`@cascet/cli`](https://www.npmjs.com/package/@cascet/cli): the `cascet`
  command for both.

Most people install one of those. Use `@cascet/core` directly to check a
gateway config, check a payee, or convert a dollar price into token units.

Live on Casper testnet, with a public test gateway listed in the official MCP
Registry. Mainnet is not open yet and will start with invited design partners,
paid in official Wrapped CSPR. CasCet's own mainnet contracts are July 2026
demos: not in the payment path, not audited.

## Install

```bash
npm install @cascet/core@0.1.1
```

Pin the exact version. The package is an ES module (use `import`, not
`require`); the project uses Node.js 22 or newer.

## Example

```ts
import { readFileSync } from "node:fs";
import { cascetConfigSchema, normalizePayTo, usdPriceToTokenUnits } from "@cascet/core";

// A payee is an account hash, never a public key: a payment to a public key
// would reach an account nobody controls, so normalizePayTo throws for one.
const payTo = normalizePayTo("account-hash-5a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107");
console.log(payTo); // "005a108dce…": "00" + the account hash

// $0.01 at 50 tokens per USD, for a token with 9 decimals:
// 500000000 raw units, that is 0.5 token.
console.log(usdPriceToTokenUnits("$0.01", { tokensPerUsd: 50, decimals: 9 })); // 500000000n

// Check a gateway config with the schema that `cascet wrap` uses.
const result = cascetConfigSchema.safeParse(JSON.parse(readFileSync("cascet.config.json", "utf8")));
if (!result.success) console.error(result.error.issues);
```

## What it exports

| Export | What it is |
| --- | --- |
| `cascetConfigSchema`, `CascetConfig`, `CascetConfigInput` | the gateway config: upstream server, payee, tokens, facilitator and prices |
| `normalizePayTo`, `isValidPayTo`, `payToSchema` | payee checks; a public key is refused |
| `usdPriceToTokenUnits` | exact conversion of a USD price into raw token units (BigInt, no floating point) |
| `NETWORK_CASPER_TESTNET`, `NETWORK_CASPER_MAINNET` | the network ids `casper:casper-test` and `casper:casper` |
| `HEADER_PAYMENT_REQUIRED`, `HEADER_PAYMENT_SIGNATURE`, `HEADER_PAYMENT_RESPONSE` | the x402 HTTP header names |
| `PaymentReceipt`, `buildPaymentGraph` | receipt types, and the tree of calls built from them |

x402 is a protocol for paying per HTTP request: the server answers 402
("Payment Required") with a price, and the client retries with a signed
payment.

## Links

- Source: [packages/core](https://github.com/mericcintosun/CasCet/tree/main/packages/core)
- Security policy and supported versions: [SECURITY.md](https://github.com/mericcintosun/CasCet/blob/main/SECURITY.md)
- Issues: <https://github.com/mericcintosun/CasCet/issues>

Apache-2.0.
