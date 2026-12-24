# Contributing to CasCet

Thanks for your interest in CasCet: pay-per-call MCP tools on Casper, with spending
limits for the agents that buy them.
This guide covers how to build the project, run the tests, and open a pull
request.

CasCet is live on Casper testnet, with a public test gateway listed in the
official MCP Registry. Mainnet is not open yet and will start with invited
design partners, paid in official Wrapped CSPR. CasCet's own mainnet contracts
are July 2026 demos: not in the payment path, not audited.

Treat changes to the payment path (`packages/client`, `packages/gateway`,
`tools/e2e/src/real-facilitator.ts`) and to `contracts/` with extra care, and
read [`SECURITY.md`](SECURITY.md) first.

## Prerequisites

- **Node.js** 22 or newer (Node 20 reached end of life on 2026-04-30). CI and
  the release workflow build and test on Node 24, the version in `.nvmrc`
  (`nvm use` picks it up). On Node 22, `pnpm test` can
  fail a test file with "Unable to deserialize cloned data": Node 22's test
  runner misreads test output that starts with a multi-byte character such as
  an emoji. Run the tests again, or use Node 24.
- **pnpm** 10.20.0 (`corepack enable` provisions the version pinned in
  `package.json`)
- **Rust**, only for the smart contracts under [`contracts/`](contracts/): the
  toolchain is pinned by the toolchain file in `contracts/`, and rustup
  installs it on first use. Add the `rustfmt` and `clippy` components;
  [`cargo-odra`](https://odra.dev) is optional (`cargo test` works without it).
- **Python** 3 (CI uses 3.12), only for the Python client under `clients/python`

## Repository layout

This is a pnpm workspace monorepo:

| Path | What it is |
| --- | --- |
| `packages/core` | Config schema, shared types, receipts and the payment graph |
| `packages/gateway` | Seller side, `cascet wrap`: puts an x402 paywall in front of an MCP server, prices its tools and runs the x402 flow |
| `packages/client` | Buyer side, `cascet connect`: the paying `fetch` with the limits, tool pinning, and the stdio bridge for MCP hosts |
| `packages/agent` | Demo code, not a product: Claude buys tools within a fixed budget (private, not published on npm, no tests) |
| `packages/cli` | The `cascet` command-line entry point (`init`, `wrap`, `connect`, `account-hash`) |
| `clients/python` | x402 paying client for Python |
| `servers/casper-defi-data` | The MCP server behind the public test gateway: CSPR market data, RWA prices, DeFi yields |
| `servers/portfolio-analyst` | A paid MCP server that buys from `casper-defi-data` (a cascade) |
| `apps/dashboard` | The website, [cascet.vercel.app](https://cascet.vercel.app) (Next.js) |
| `contracts` | Odra 2.12.0 smart contracts (`ReceiptRegistry`, `RevenueSplit`, `CascadeController`, `PaymentChannel`, `DemoToken`) and their deploy CLI; `external/` holds the contract CasCet deploys as CX402 ([details](contracts/README.md)) |
| `tools/e2e` | CasCet's own x402 facilitator and the end-to-end demos |
| `examples/wrap-third-party` | Wrapping the official `server-everything` MCP server, end to end on testnet |
| `registry` | The MCP Registry entry for the public test gateway (`server.json`) |
| `docs` | Buyer and seller guides, architecture, on-chain record, testing playbook, and the archived July 2026 buildathon docs ([index](docs/README.md)) |

## Getting started

```bash
pnpm install --frozen-lockfile   # fails if pnpm-lock.yaml is out of date
pnpm build                       # builds packages/* and servers/*
pnpm typecheck                   # typechecks the whole workspace
pnpm test                        # unit tests of every package that has them
```

To try the payment flow end to end with your own testnet keys, follow
[`examples/wrap-third-party`](examples/wrap-third-party/README.md). The demo
scripts in `tools/e2e` (`demo`, `demo-real`, `demo-real-wcspr`, `agent`,
`connect-demo`) sign with the CasCet operator key by default, which is not in
the repository, so they run on the maintainer's machine. `fund-token` and
`wrap-wcspr` default to the operator key too, but sign with your own testnet
key when you pass `--key /absolute/path/to/key.pem`.
[`docs/testing-playbook.md`](docs/testing-playbook.md) lists what each check
proves.

## Maintainer demos

The scripts in `tools/e2e` make real payments on Casper. Except `demo-real-mainnet`, the
demos sign with the CasCet operator key (`contracts/keys/deployer_secret_key.pem`) by
default, as fee payer and receipt recorder. That key is not in the repository, so the demos
run on the maintainer's machine. The buyer in each demo is `tools/e2e/keys/agent.pem` (in
`demo`, the analyst gateway also pays from `tools/e2e/keys/analyst.pem`). None of the demos
has a dry run.

| Command (`pnpm --filter @cascet/e2e …`) | What it does | Network |
|---|---|---|
| `gen-keys` | writes throwaway ed25519 keys (`agent`, `analyst`, `seller-data`, `seller-analyst`) to `tools/e2e/keys/`, mode 600, and skips any that exist | none |
| `demo` | a cascade: the agent pays $0.10 for `analyze_portfolio`, which buys data tools from a second gateway. Every hop settles in CX402 (CasCet test token) through CasCet's own facilitator and is recorded in the testnet `ReceiptRegistry`. The run fails unless at least three downstream payments link to the root payment | testnet |
| `demo-real` | one paid call in CX402, settled by CasCet's own facilitator; prints the gas, refund and net cost of each transaction | testnet |
| `demo-real-wcspr` | the same in official Wrapped CSPR, settled by CasCet's own facilitator. With `CASCET_FACILITATOR=hosted` it settles through the hosted CSPR.cloud facilitator instead and needs `CSPR_CLOUD_TOKEN`. No run of this command on that path is recorded yet; [payments to another test gateway](docs/onchain.md#payments-through-the-hosted-facilitator-december-2026) are | testnet |
| `agent` | Claude buys data tools within a fixed budget, through the Anthropic API (`ANTHROPIC_API_KEY`) | testnet |
| `connect-demo` | Claude Code (`claude -p`, logged in on a Max or Pro plan) buys the same tools through `cascet connect` | testnet |
| `demo-real-mainnet` | one payment on Casper mainnet in CasCet's own token, not Wrapped CSPR. It does not read `contracts/keys/`: it takes `CASCET_FACILITATOR_KEY`, `CASCET_FACILITATOR_TOKEN`, `CASCET_FACILITATOR_STATE_FILE` and, for receipts on chain, `CASCET_RECORDER_KEY` from the environment. See [`docs/mainnet-readiness.md`](docs/mainnet-readiness.md) | mainnet |

Helpers:

- `fund-token <token package hash> <account hash> <amount>` sends tokens, and
  `wrap-wcspr <cspr>` wraps testnet CSPR into official Wrapped CSPR. Both are dry runs
  unless you add `--send`, refuse mainnet, and sign with the operator key unless you pass
  `--key /absolute/path/to/key.pem`. To answer a
  [test-token request](https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml):
  if it gives a public key, `npx -y @cascet/cli@0.1.2 account-hash <public key>` prints the
  account hash. Run `fund-token` once without `--send` to check, then send official testnet
  Wrapped CSPR (the amount is in whole tokens):
  `fund-token 3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e <their account hash> <amount> --send`.
  For CX402 (CasCet test token), use its package hash
  `cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3` instead.
- `facilitator-watch` is read-only. It reads the hosted CSPR.cloud facilitator's
  `GET /supported` without credentials and fails when the `exact` scheme on
  `casper:casper` or `casper:casper-test` is missing or the answer's shape has
  changed. It also fails on additions, so a red run means "look", not always "broken".
- `probe-mainnet-wcspr` is read-only. It reads the official Wrapped CSPR contract on
  mainnet from a public node: its package versions and lock status, the arguments of
  `transfer_with_authorization`, and its name, symbol and decimals.
- `settle-report <tx-hash> …` is read-only. It prints the gas limit, consumed gas, refund
  and net cost of settle transactions (`--network casper:casper` for mainnet).
- `facilitator` runs CasCet's own facilitator on its own, as the
  [seller guide](docs/sellers.md#run-the-self-hosted-facilitator) describes.

`pnpm --filter @cascet/dashboard dev` serves the website at http://localhost:3939; the
demos' gateways push their receipts to it while it runs. Its on-chain views need a
CSPR.cloud access token in `CSPR_CLOUD_TOKEN`.

## Tests

TypeScript tests use Node's built-in test runner through `tsx`; no other test
framework is used. Put a test next to the code it covers as `*.test.ts`, and give
the package this script so `pnpm test` (`pnpm -r test`) picks it up:

```json
"test": "tsx --test \"src/**/*.test.ts\""
```

Python client tests use the standard library:

```bash
python3 -m pip install -r clients/python/requirements.txt
PYTHONPATH=clients/python python3 -m unittest discover -s clients/python/tests
```

## Smart contracts

```bash
cd contracts
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked # Odra unit tests in the mock VM (or: cargo odra test)
```

## What CI checks

Every pull request to `main` runs ([`.github/workflows`](.github/workflows)):

- `pnpm install --frozen-lockfile`, `pnpm build`, the dashboard's
  `next build`, `pnpm typecheck` and `pnpm test` on Node 24 (the release
  workflow builds and tests on Node 24 too);
- the Python client's unit tests;
- `pnpm audit --prod --audit-level=high`;
- `cargo fmt --check`, `cargo clippy --all-targets --locked -- -D warnings`,
  `cargo test --locked` and `cargo audit` for the contracts;
- `node scripts/check-docs.mjs`: no retired or false phrases outside
  `docs/archive/`, and every command that runs or installs a `@cascet` package
  pins the version in that package's `package.json`. The few files that name
  the phrases in order to test for them are in the script's `PHRASE_LISTS`.
  Known hits in files that other pull requests rewrite go into its `PENDING`
  list: they are printed but do not fail the check yet;
- CodeQL for TypeScript/JavaScript, Python, Rust and the workflows.

The same checks also run on `main` every Monday. On Mondays the
[Facilitator watch](.github/workflows/facilitator-watch.yml) workflow also
checks the hosted facilitator (see `facilitator-watch` under Maintainer demos).

## Dependencies

- Keep `pnpm-lock.yaml` in sync: run `pnpm install` after changing a
  `package.json` and commit the lockfile in the same pull request.
- Prefer no new dependency. When one is needed, say why in the pull request.
- Security overrides in `pnpm-workspace.yaml` are floors (`^x.y.z`), never exact
  pins. An advisory may only be accepted under `auditConfig` with a comment that
  says why and what change removes it.
- GitHub Actions are pinned to full commit SHAs with the version in a comment.
- Dependabot ([`.github/dependabot.yml`](.github/dependabot.yml)) proposes a release
  only once it has been public for seven days; security updates do not wait.
  Minor and patch updates come as one grouped pull request a week, the GitHub
  Actions as another, and the Odra crates together.
- `@x402/*`, the payment SDK, comes in a group of its own, majors included. Treat
  each one as a planned migration: read the release notes and run the payment
  tests before merging.
- Majors of `next`, `tailwindcss`, `tailwind-merge`, `lucide-react` and
  `@types/node` are ignored until February 2027.
- An Odra update also changes the proxy wasm that `wrap-wcspr` checks by size and
  SHA-256 (`tools/e2e/src/odra-proxy.ts`). Update that pin, and measure one testnet
  deposit, in the same pull request.

## Pull requests

1. Fork the repo and create a topic branch off `main`.
2. Keep the workspace green: everything listed under "What CI checks" must
   pass before you push.
3. Add tests for behaviour you change, especially on the payment path.
4. Write clear commit messages; keep unrelated changes in separate PRs.
5. Fill out the pull request template and link any related issue.
6. Never commit secrets, private keys or `.env` files. Keys made by
   `pnpm --filter @cascet/e2e gen-keys` are throwaway testnet keys; never fund
   them on mainnet.

## Releases

The maintainer releases by pushing a `v*` tag whose version matches all four public
packages. The [publish workflow](.github/workflows/publish.yml) builds, tests and
publishes them with npm trusted publishing and provenance; no npm token is
involved. It then creates the GitHub Release from that version's section of
[`CHANGELOG.md`](CHANGELOG.md), so write the notes first: without them the tag
fails before anything is published.

## Reporting bugs, asking questions, requesting features

Use the issue templates under **New issue**; questions are welcome there too.
For security-sensitive reports, follow [`SECURITY.md`](SECURITY.md) instead of
opening a public issue.

## Code of Conduct

Participation is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contributions are licensed under the
[Apache License 2.0](LICENSE).
