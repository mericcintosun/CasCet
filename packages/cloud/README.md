# @cascet/cloud (private, testnet only for now)

CasCet Cloud is the service behind CasCet's paid plans: hosted gateways, a team control panel, and setup and
support orders. CasCet sells these plans through its own x402 paywall on Casper, paid in the official Wrapped
CSPR (WCSPR) with prices set in USD and converted at a configured rate.

What it does not do:
- It never holds buyer funds. Buyer-to-seller payments stay direct; CasCet's own revenue arrives as separate
  payments from a seller or a team to CasCet's revenue account.
- It holds no chain key. The config has no key fields (any field ending in `path`, `pem`, `privatekey`,
  `secretkey`, `seed` or `mnemonic` is refused), and the revenue account is an account hash.
- It does not take a share of buyer payments. The optional usage fee (below) is charged against a seller's
  prepaid CasCet credit and is off by default.

Prices in the catalog are placeholders until the owner sets them. During the design-partner pilot (January to
March 2027) access is given with pilot grants, not sold.

## Run it locally on testnet

```sh
export PATH=<node 24>/bin:$PATH          # node:sqlite needs Node 24
pnpm install --frozen-lockfile && pnpm build
node packages/cloud/dist/bin.js kek-init /tmp/cascet-cloud/kek      # 32 random bytes, 0600, never overwrites
cp packages/cloud/deploy/cloud.testnet.example.json /tmp/cascet-cloud/cloud.json
# edit: listen 127.0.0.1:4600, publicOrigin http://127.0.0.1:4600, dataDir /tmp/cascet-cloud/data,
#       adminPublicKeys [your public key], revenue.payTo, facilitator.url, assets.wcspr rate
CASCET_CLOUD_KEK_FILE=/tmp/cascet-cloud/kek node packages/cloud/dist/bin.js serve --config=/tmp/cascet-cloud/cloud.json
curl -s http://127.0.0.1:4600/health
```

`cascet cloud whoami --key=<pem>` prints a key's public key and account hash offline. Then, with
`CASCET_CLOUD_URL=http://127.0.0.1:4600`:

```sh
cascet cloud login --key=<pem>
cascet cloud support orders
cascet cloud support intake <orderId> --file=intake.json      # contact, https links, notes; never secrets
cascet cloud admin orders | order <id> --status=in_progress --hours-used=2 --note=...
cascet cloud admin grant <publicKey|accountId> <hosted_gateway|team|support> --until=<ISO> --reason=... [--source=pilot|admin]
cascet cloud admin refund <paymentId> --tx=<refund transfer hash> --note=...
cascet cloud admin accounts | payments | ledger-verify
```

Admin commands need a key listed in `adminPublicKeys` and a session younger than 10 minutes; the CLI signs in
again for each admin command. Every admin write is recorded in `audit_log`.

## Service commands

```
cascet-cloud serve [--config=path]                 run the service (default $CASCET_CLOUD_CONFIG)
cascet-cloud kek-init <path>                       new KEK file for hosted-gateway secrets
cascet-cloud ledger-verify [--config=path]         recompute the ledger hash chain
cascet-cloud backup --out=<empty dir> (--data-dir=<dir> | --config=<path>) [--recipient=<x25519 hex>]
cascet-cloud backup --restore-check --in=<dir> [--identity=<file>] [--out=<empty dir>]
cascet-cloud backup --keygen --identity=<new file> (owner's laptop; prints the recipient public key)
```

A backup copies the database (SQLite online backup), checks the copy (integrity and ledger chain), copies the
billing and tenant receipt files, writes a manifest with sha256s and, with a recipient, seals every file to
the owner's X25519 public key (X25519 + HKDF-SHA256 + AES-256-GCM, the file name bound as AAD). It refuses a
non-empty output folder and never copies the KEK or any key file. `CASCET_CLOUD_BACKUP_RECIPIENT` can replace
`--recipient`.

## Config

One JSON file (example with placeholders: `deploy/cloud.testnet.example.json`; schema: `src/config.ts`).
Main fields: `network`, `listen`, `publicOrigin`, `dataDir`, `adminPublicKeys`, `revenue.payTo`,
`facilitator`, `assets.wcspr` (rate and when it was set), `billing`, `catalog`, `pilot.endsAt`, `lapse`,
`hosted`, `usageFee`, `teams`. A facilitator API key is accepted only as a `"${NAME}"` reference to an
environment variable.

## Flags and their locks

| Switch | Off by default | Needs |
|---|---|---|
| Sales (`/pay/*`) | `billing.salesOpen: false` | the owner sets prices; `/pay/*` is also left out of the Caddy routes until then |
| Mainnet billing | yes | `network: casper:casper`, `billing.mainnet: true` and env `CASCET_CLOUD_MAINNET=on`; a configured price for every SKU. Not before mainnet launches and the owner decides |
| Hosted gateways on mainnet | always refused in this version | — |
| Usage fee | yes | all four: `usageFee.enabled`, env `CASCET_CLOUD_USAGE_FEE=on`, `perCallNanoUsd > 0`, a non-empty `legalMemoRef`. Stays off until a lawyer has reviewed it |
| Loopback upstreams | yes | `hosted.allowLoopbackUpstream`, env `CASCET_CLOUD_DEV=on`, testnet and a loopback listen address (tests and the e2e only) |
| Pilot grants | — | may not run past `pilot.endsAt` |

## Deploying

See `deploy/DEPLOY.md`: Node 24 check, a separate Unix user, the KEK as an encrypted systemd credential, a
hardened unit, egress rules, the Caddy snippet, the nightly sealed backup and the monthly restore drill.
Deploying is done by the owner.

## Honest limits

- Testnet only. Mainnet billing waits for the owner's decision and for mainnet in January 2027.
- One process, one SQLite file, one small VPS shared with other services. No high availability.
- Hosted-gateway secrets are encrypted at rest, but the running process (and root on the VPS) can read them
  in memory. If the VPS is lost they cannot be restored elsewhere: sellers set them again.
- Refunds are manual: the owner sends the transfer from the revenue wallet off the VPS, then records it.
- Intake refuses anything that looks like a key, token, password or seed phrase. That includes public keys
  and account hashes, because a private key looks the same.
- The ledger is hash-chained and append-only inside the database; it is not anchored on chain.
- No independent security review has been done yet.
