# @cascet/client

Spending limits for AI agents that pay for MCP tools. MCP (Model Context
Protocol) is the standard way AI apps call outside tools, and x402 is a
protocol for paying per HTTP request: the server answers 402 ("Payment
Required") with a price, and the client retries with a signed payment.

`@cascet/client` answers those 402 requests with a Casper payment, but only to
the sellers, in the tokens, on the networks and up to the amounts you allow. A
request outside those limits is refused before anything is signed.

It is the library behind `cascet connect`, the buyer bridge in
[`@cascet/cli`](https://www.npmjs.com/package/@cascet/cli). If you use an MCP
host (an app that connects an AI model to MCP servers), start there: it needs
no code.

Live on Casper testnet, with a public test gateway listed in the official MCP
Registry. Mainnet is not open yet and will start with invited design partners,
paid in official Wrapped CSPR. CasCet's own mainnet contracts are July 2026
demos: not in the payment path, not audited.

## Install

```bash
npm install @cascet/client@0.1.1
```

Pin the exact version: 0.1.0 is deprecated and unsupported. The package is an
ES module (use `import`, not `require`); the project uses Node.js 22 or newer.

## Example: a payment the limits refuse

This needs a Casper testnet key in PEM format, and no funds.

```ts
import { createPayingFetch, PaymentRefusedError } from "@cascet/client";

const payer = await createPayingFetch({
  privateKeyPath: "./agent.pem", // a throwaway Casper testnet key
  networks: ["casper:casper-test"],
  // The seller of CasCet's public test gateway (the payTo in its /.well-known/x402.json).
  allowedPayTo: ["005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107"],
  // Official testnet Wrapped CSPR.
  allowedAssets: ["hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"],
  budget: {
    maxPerCallRaw: "1000000000", // 1 Wrapped CSPR (9 decimals)
    maxSessionRaw: "5000000000", // 5 Wrapped CSPR
  },
});

try {
  const res = await payer.fetch("https://cascet.mericcintosun.com/tools/get_cspr_market_data", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  console.log(res.status, await res.text());
  console.log("authorized this session:", payer.spentRaw());
} catch (err) {
  if (!(err instanceof PaymentRefusedError)) throw err;
  console.error(err.message); // "payment refused: …"; nothing was signed
}
```

On 2026-12-11 the public test gateway priced this tool at 5.85 testnet Wrapped
CSPR (5850000000 raw units) or 0.5 CX402, CasCet's test token. The per-call
limit is 1 Wrapped CSPR and CX402 is not in `allowedAssets`, so `fetch` throws
`PaymentRefusedError` and nothing is signed. To pay, raise `maxPerCallRaw` and
fund the key with testnet Wrapped CSPR.

## Options

| Option | What it does |
| --- | --- |
| `privateKeyPath` | PEM private key of the paying account; `keyAlgorithm` is `ed25519` (default) or `secp256k1` |
| `networks` | networks it pays on; default `["casper:casper-test"]`; add `"casper:casper"` to pay on mainnet |
| `allowedPayTo` | sellers it may pay: account hashes (`00…` or `account-hash-…`) |
| `allowedAssets` | tokens it may pay in: package hashes (`hash-…`) |
| `budget.maxPerCallRaw` | the most it pays for one call, in raw token units |
| `budget.maxSessionRaw` | the most it pays in this session, per token, in raw token units |
| `onPayment` | called after each signed payment; it cannot stop the payment |
| `timeoutMs` | deadline for one call in ms; default 30000 |

Set both allowlists and both budgets. `cascet connect` refuses to start
without them unless you override it with `--allow-any-seller` (allowlists) or
`--allow-unlimited-budget` (budgets). This library does not refuse: it logs a
one-time warning when an allowlist is missing or no budget is set, then pays
without that limit.

## What the limits do not cover

- The limits live in this client, in the buyer's own process. The gateway and
  the chain do not enforce them, and another program that uses the same key is
  not bound by them.
- The session total is kept in memory, so it starts again from zero when the
  process restarts.
- The real ceiling is the key's token balance. Put no more on the agent's key
  than it may spend.

## Also exported

- `PaidMcpHttpClient`: a small MCP client over HTTP. Give it the `fetch` of a
  paying fetch, and its tool calls pay within the same limits.
- `runBridge`: the stdio bridge behind `cascet connect`.
- `SpendPolicy` and `refusalReason`: the limit checks on their own.
- `accountHashFromPublicKey`: the payee value (`00` + account hash) for a
  public key.

## Links

- Source: [packages/client](https://github.com/mericcintosun/CasCet/tree/main/packages/client)
- Set up a buyer with limits, no code: <https://cascet.vercel.app/connect?preset=public-test>
- Security policy and supported versions: [SECURITY.md](https://github.com/mericcintosun/CasCet/blob/main/SECURITY.md)
- Issues: <https://github.com/mericcintosun/CasCet/issues>

Apache-2.0.
