# Security Policy

Live on Casper testnet, with a public test gateway listed in the official MCP
Registry. Mainnet is not open yet and will start with invited design partners,
paid in official Wrapped CSPR. CasCet's own mainnet contracts are July 2026
demos: not in the payment path, not audited.

Please report security problems privately, as described below, and never in a
public issue, pull request or discussion.

## Review status

CasCet has **not** had an external security audit, and none is planned. An
internal review of the whole repository took place on 2026-10-20. Its fixes were
merged in November 2026 (pull requests #18 and #19) and shipped in the npm
packages `@cascet/*` 0.1.1. The fixes to CasCet's own contracts are in the code
but not on chain: installed contract packages keep the code they were installed
with in July 2026 (see [`contracts/CHANGELOG.md`](contracts/CHANGELOG.md)).
Nothing in this repository or on the website should be read as "audited".

The payment path keeps no funds in CasCet contracts. CasCet uses x402, a
protocol for paying per HTTP request: each payment is one
`transfer_with_authorization` call on the token contract, straight from the
buyer's account to the seller's. `RevenueSplit`, `CascadeController` and
`PaymentChannel` are frozen demo deployments from July 2026: not audited, not in
the payment path, no plan to hold value. Do not put value in them.

## Scope

### In scope

In order of priority:

1. **The npm packages** `@cascet/core`, `@cascet/client`, `@cascet/gateway` and
   `@cascet/cli`, **version 0.1.1 and later**. They hold the payment path: the
   buyer's spending limits (`@cascet/client` and `cascet connect`) and the
   seller's paywall (`@cascet/gateway`).
2. **The public test gateway** at `https://cascet.mericcintosun.com`, on Casper
   testnet. Test it within the rules under
   [Reporting a vulnerability](#reporting-a-vulnerability).
3. **CasCet's use of the official Wrapped CSPR**: how CasCet builds, checks and
   settles payments in it, on testnet today and on mainnet as planned. The
   Wrapped CSPR contract itself is not CasCet's and is out of scope.
4. **The self-hosted x402 facilitator**
   ([`tools/e2e/src/real-facilitator.ts`](tools/e2e/src/real-facilitator.ts),
   started by `pnpm --filter @cascet/e2e facilitator`). A facilitator checks a
   signed payment and submits it to Casper; this one signs and pays for the
   settlement transactions.
5. The `main` branch of this repository, including the Python client
   (`clients/python`) and the website at <https://cascet.vercel.app>.
6. CasCet's contracts: the testnet deployments listed in
   [`docs/onchain.md`](docs/onchain.md) and the mainnet demo deployments below.
   Testnet tokens have no value, but please report problems there the same way.

### Mainnet demo deployments (July 2026)

CasCet installed these six contract packages on Casper mainnet (chain `casper`)
in July 2026. None of them is in the payment path and none is audited. Reports
are welcome, but five of the six packages are locked: they cannot be upgraded,
so they cannot be patched. The CX402 package is not locked; CasCet's deployer
account can still upgrade it. Open any package at
`https://cspr.live/contract-package/<hash>`.

| Contract | Package hash | Locked |
| --- | --- | --- |
| CX402, CasCet's test token (on-chain name "CasCet X402 Token", symbol "WCSPR") | `8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41` | No |
| ReceiptRegistry | `f86bef35062e92d06b8171cf4131fdf557463589aca9112a348e5eb24159eb93` | Yes |
| RevenueSplit | `269afcceb147db41f68f5721df7b3957e5efeefb3bedbb9deba324c3a45d09c5` | Yes |
| CascadeController | `c7e56988214c62dc5eda20b14894a7514f7388560850b6db3094758363a62189` | Yes |
| PaymentChannel | `db2dc42b76f354e7716cafea8619ae6bc85fe50bc3e73979c2360dbba1458c57` | Yes |
| DemoToken (on-chain name "Wrapped CSPR (CasCet demo)", symbol "WCSPR") | `3da88daf3f276d915ea4f6734e0d4b3d4781358734c369b95de028a2c094fe74` | Yes |

Neither CasCet token is Wrapped CSPR. See
[Impersonation and scams](#impersonation-and-scams) and
[`docs/onchain.md`](docs/onchain.md#cascets-own-tokens-on-mainnet-retired-demo-tokens).

The CX402 token is an instance of the reference `transfer_with_authorization`
token from [make-software/casper-x402](https://github.com/make-software/casper-x402)
(see [`NOTICE`](NOTICE)). Its deployment is in scope; if the bug is in the
upstream code itself, we will help you report it there as well.

### Out of scope

- The Casper network itself, the official Wrapped CSPR contract, the hosted
  CSPR.cloud facilitator and other third-party services. Report those to their
  maintainers (tell us too if CasCet is affected).
- Vulnerabilities in dependencies that CasCet cannot reach. If a dependency
  advisory is reachable through CasCet, it is in scope.
- Volumetric denial of service, spam, social engineering and physical attacks.

## Supported versions

| Version | Supported |
| --- | --- |
| `@cascet/*` 0.1.1 and later | Yes |
| `@cascet/*` 0.1.0 | **No.** It predates the payment-path fixes (no payTo or asset allowlist, no TLS guard), and npm marks it deprecated. Upgrade to 0.1.1 or later. |
| `main` branch | Yes. Fixes land here first. |
| Mainnet demo contracts (July 2026) | Reports welcome. Locked packages cannot be patched. |

## Reporting a vulnerability

1. **Preferred:** GitHub private vulnerability reporting. Open the repository's
   **Security** tab and choose **Report a vulnerability**, or go to
   <https://github.com/mericcintosun/CasCet/security/advisories/new>. If GitHub
   does not show a **Report a vulnerability** button, use the email below.
2. **Alternatively:** email **mericcintosunn@gmail.com** with "CasCet security"
   in the subject. This inbox is monitored.

CasCet has one maintainer, who reads every report.

Please include:

- a description of the issue and its impact (which component, which network);
- steps to reproduce, ideally a proof of concept against **testnet**;
- the commit hash, package version or contract package hash you tested;
- whether you want to be credited, and under which name.

Do not move, freeze or burn funds you do not own, do not access other people's
data, and do not degrade the public test gateway or the website for others. Use
your own testnet keys. Testing that follows these rules is welcome, and we will
not take action against it.

There is no paid bug bounty at this time.

## Coordinated disclosure (90 days)

- We acknowledge your report within **3 business days**.
- We confirm or reject the issue, with a severity estimate, within
  **10 business days**.
- We aim to release a fix within **90 days** of your report, and sooner for
  anything that puts funds at risk. If funds are at immediate risk, we may first
  take the affected service offline.
- We publish a GitHub security advisory when the fix is released, crediting
  you unless you prefer otherwise.
- Please keep the details private until the fix is released or 90 days have
  passed, whichever comes first. If we need more time we will ask you, explain
  why, and agree on a new date with you.

## Official channels

These are CasCet's official channels. Anything else that uses the name is not
CasCet.

- Code: <https://github.com/mericcintosun/CasCet>.
- npm: the `@cascet` scope (`@cascet/core`, `@cascet/client`, `@cascet/gateway`
  and `@cascet/cli`). Since 0.1.1, every version is published from this
  repository by [`.github/workflows/publish.yml`](.github/workflows/publish.yml)
  through npm trusted publishing, with provenance.
- Website: <https://cascet.vercel.app>.
- Public test gateway: `cascet.mericcintosun.com` (Casper testnet only).
- Official MCP Registry entry: `io.github.mericcintosun/cascet-casper-defi-data`.
- X: [@cascet_app](https://x.com/cascet_app).

We never send install commands or upgrade links by direct message, and we never
ask for a private key or a seed phrase. A real release is a `v*` tag in this
repository and npm versions whose provenance points back to that tag.

### Check a release

Provenance is a signed record, made by the publish workflow, of where and how a
package version was built. On the package's npmjs.com page, its provenance
section must name:

- the source repository `github.com/mericcintosun/CasCet`;
- the build file `.github/workflows/publish.yml`;
- the commit of the release tag. For 0.1.1 that is tag `v0.1.1`, commit
  `8551231678097f6edc44f1f3718876b05ec889c4`.

In a project that installed the packages, `npm audit signatures` verifies the
registry signatures and the provenance. A `@cascet` version without provenance,
or with provenance from anywhere else, is not an official release: do not
install it, and report it as described above.

## Impersonation and scams

- CasCet has no token sale and no airdrop.
- On Casper mainnet, the token named "CasCet X402 Token" with the symbol
  `WCSPR` (package `8dd4f1aa…`) is CasCet's demo token CX402, and the token
  named "Wrapped CSPR (CasCet demo)", also with the symbol `WCSPR` (package
  `3da88daf…`), is CasCet's DemoToken. Neither is Wrapped CSPR. They have no
  value and cannot be redeemed. The official Wrapped CSPR on mainnet is package
  `8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6`.
- CasCet has no Discord or Telegram community. A group that claims to be one
  is not CasCet.

If you see something that impersonates CasCet, tell us in a
[GitHub issue](https://github.com/mericcintosun/CasCet/issues) or by email to
the address above.

## Key handling

- Private keys, access tokens and `.env` files are never committed.
  `.gitignore` and `.vercelignore` exclude `*.pem`, `keys/` directories and
  `.env` files, so neither git nor a Vercel deployment picks them up.
- Vercel skips builds of Dependabot branches
  ([`apps/dashboard/vercel.json`](apps/dashboard/vercel.json)), so an unreviewed
  dependency update never runs in a Vercel build.
- Mainnet keys are never committed and are not available to CI. The release
  workflow publishes the npm packages with npm trusted publishing (OIDC) and
  needs no stored npm token; only its publish job, which runs no dependency
  code, can request the OIDC token.
- Keys made by `pnpm --filter @cascet/e2e gen-keys` are throwaway testnet keys.
  `gen-keys` creates each key file with mode 600 and never overwrites one that
  exists. Never fund them on mainnet.
- The maintainer demo `pnpm --filter @cascet/e2e demo-real-mainnet` pays from
  `tools/e2e/keys/agent.pem`, the path `gen-keys` writes to. On mainnet that
  file must be a dedicated payer key, created and stored separately (never a
  `gen-keys` output) and funded with a small float only.
- If you find a key, token or other secret in this repository, its history, a
  published package or a deployment, report it privately as described above.
  We rotate it and tell you when that is done.
