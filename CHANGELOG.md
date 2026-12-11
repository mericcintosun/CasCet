# Changelog

Release notes for the npm packages `@cascet/core`, `@cascet/client`,
`@cascet/gateway` and `@cascet/cli`, which are released together with one
version. The contracts have their own [changelog](contracts/CHANGELOG.md).

## 0.1.2 (unreleased)

Not on npm yet: the latest release is 0.1.1.

### Breaking changes, and what to do when you upgrade

1. **`GET /receipts` is off by default** and answers 404. To read receipts
   over HTTP, set `"receipts": { "expose": "token" }`, put a secret of at
   least 32 characters in `CASCET_RECEIPTS_TOKEN` in the gateway's
   environment, and send it as `Authorization: Bearer <token>`. 0.1.1 served
   every buyer's receipts to anyone who could reach the gateway.
2. **Mainnet configs need an explicit rate and a node.** On `casper:casper`
   the gateway refuses an asset without `tokensPerUsd` (0.1.1 used the testnet
   demo rate of 50 without a word), and an asset that the hosted facilitator
   settles when neither `settlement.nodeUrl` nor `anchoring.nodeUrl` is set.
3. **`${NAME}` is an environment reference** in a facilitator's `apiKey` and in
   the values of `upstream.env` and `upstream.headers`. The gateway resolves it
   when it starts, and does not start while a referenced variable is unset or
   empty. Write `$${` for a literal `${`.
4. **A facilitator `apiKey` never travels over plain http to another host.**
   A config whose facilitator `url` would do that is refused: use `https://`,
   or plain http only to this machine (`localhost`, `127.0.0.1`, `[::1]`).
5. **The message of an unpaid call** is now
   `Payment required: pay per call with cascet connect. Setup: <url>` (it was
   `payment required`), where the URL is the new `buyerHelpUrl`, or
   `https://cascet.vercel.app/connect` without one. The `[PAID …]` note of
   each priced tool stays byte for byte the note of 0.1.1 unless the config
   sets `buyerHelpUrl`. Setting it changes every paid tool's description:
   buyers on 0.1.1 then quarantine every paid tool until they accept it, and
   buyers on 0.1.2 once, unless the URL is CasCet's own page.
6. **Tool pins.** The pin file keeps the format of 0.1.1 (version 1), so
   bridges of both versions can share `~/.cascet/tool-pins.json`; do not
   delete it, which would drop every pin. A 0.1.2 bridge leaves the price out
   of a paid tool's digest, so the digest it prints for a paid tool differs
   from the one 0.1.1 printed: accept a change with the digest that the bridge
   you restart printed. A seller's own `buyerHelpUrl` stays in the digest.
7. **Stopping.** Under `cascet wrap` or the gateway's bin, the first SIGINT or
   SIGTERM lets calls in flight finish. A repeat within 2 s is the same stop
   (under npx one Ctrl-C reaches the gateway twice); a signal sent at least
   2 s later exits at once with code 1. For a systemd service, set
   `KillMode=mixed` and a `TimeoutStopSec` of at least the drain bound that
   `wrap` prints, and run an installed exact version rather than npx.
8. **The receipt log is private.** `.cascet/<name>.receipts.jsonl` is created
   readable by its owner only (folder 0700, file 0600). At start-up the
   gateway sets a log that an older gateway left open to other users to 0600,
   and says so in its log.
9. **`cascet connect`'s start-up log** says `per-run=` instead of `session=`
   for the total per bridge run.
10. **CasCet's test token is labelled CX402 (CasCet test token)** in the
    testnet template, the example configs and the registry config, so its
    derived asset id and the receipts' `assetSymbol` change from
    `wcspr`/`WCSPR` to `cx402`/`CX402`. WCSPR now only ever means the official
    Wrapped CSPR.
11. **Repo tools.** The self-hosted facilitator refuses `casper:casper` until
    `CASCET_SELLER_ACCOUNT_HASH` and `CASCET_ALLOWED_ASSETS` are set. The
    Python examples need `--asset` on mainnet and pay there only in the
    official Wrapped CSPR: `--asset legacy` (CX402) is testnet only.

### New

- `cascet init --network mainnet` writes a mainnet template: the official
  Wrapped CSPR, the hosted facilitator with `"apiKey": "${CSPR_CLOUD_TOKEN}"`,
  a mainnet node for the on-chain checks, and placeholders for `payTo`,
  `publicUrl` and the rate, which `cascet wrap` refuses until you fill them in.
  `examples/wrap-third-party/cascet.mainnet-wcspr.config.json` is the same
  setup in front of a third-party MCP server.
- `upstream.headers` for an http upstream (sent only over https, or plain
  http to this machine), with `${NAME}` references.
- `receipts.expose: "token"`: `GET /receipts` for the bearer of
  `CASCET_RECEIPTS_TOKEN` only.
- `buyerHelpUrl`: where a caller without a paying client learns to pay.
- `cascet wrap` prints what each tool costs in each token, warns about a
  price below the gas of one settlement that the seller's own fee payer pays,
  and warns about secrets written out in a config file that others can read:
  a facilitator `apiKey`, `upstream.headers`, and `upstream.env` values whose
  names look secret.
- `cascet connect` warns when the wallet key sits inside the working
  directory, or when group or others can open it.
- Commands printed for you quote a path that needs it (`chmod 600 '…'`).

### Mainnet status

As of 2026-12-11 no official Wrapped CSPR payment has settled on mainnet
through CasCet; the first run is planned for 2026-12-22. Start with your
smallest price, and with small buyer caps: they are raw units, and at 673
WCSPR per USD a $0.01 call is 6730000000.

### Before this release is published

- Deploy the site's updated `/connect` page first: the unpaid-call message
  sends every caller there, and the live Mainnet tab still suggests a token
  other than the official Wrapped CSPR.
- In the commit that sets every package version to 0.1.2, raise every
  `@cascet/cli` pin in `packages/cli/README.md` and
  `packages/gateway/README.md` to 0.1.2 and remove the
  "(0.1.2, not yet published)" markers; `readme-pins.test.ts` in
  `packages/cli` fails until both are done.

### Upgrade

Change the pinned version to `@cascet/cli@0.1.2` in every MCP host config and
every service that runs `cascet wrap`, then restart them.

## 0.1.1 and earlier

Not recorded here: see the commit history on GitHub.
