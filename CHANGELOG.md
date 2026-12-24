# Changelog

Release notes for the npm packages `@cascet/core`, `@cascet/client`,
`@cascet/gateway` and `@cascet/cli`, which are released together with one
version. The contracts have their own [changelog](contracts/CHANGELOG.md).

## Unreleased

- **Fixed: payments through the hosted facilitator to a gateway opened by its IP
  address.** The firewall in front of `x402-facilitator.cspr.cloud` refuses any
  request that contains a URL with an IPv4 address (HTTP 403). Buyers repeat the
  gateway's address in each payment, so every payment to a gateway opened as
  `http://127.0.0.1:4402/mcp` was refused; nothing was charged. The gateway now
  leaves such an address out of what it sends to the hosted facilitator. With
  0.1.2, open the gateway as `http://localhost:4402/mcp`, or set `publicUrl` to
  an address with a domain name.
- When a facilitator's answer is an HTML page, the error says so and quotes only
  its title and headings.

## 0.1.2 (2026-12-13)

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
12. **Node.js 22.12 or later.** The four packages now declare
    `"engines": { "node": ">=22.12" }` (0.1.1 declared `>=20`). On an older
    Node.js, npm warns when it installs them, and refuses to when
    `engine-strict` is set.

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
- The `exports` of `@cascet/core`, `@cascet/client` and `@cascet/gateway` have
  a `default` condition next to `import`, so a resolver that does not set
  `import` finds the entry point too. On Node.js 22.12 or later that includes
  `require()`.

### CasCet Cloud preview (testnet)

CasCet Cloud is CasCet's hosted service: hosted gateways for sellers, a team
control panel for buyers, and setup and support orders. It is not open: its
plans are not on sale. This release carries its client side as a testnet
preview, and none of it runs unless you ask for it.

- `cascet cloud` and `cascet team` are new commands. `cascet cloud` signs in
  to a CasCet Cloud service with a Casper key and manages an account there:
  plans, hosted gateways, teams and support orders. `cascet team join` enrolls
  an agent's key in a team, and `cascet team status` shows the team policy
  the bridge would enforce. Both talk only to the address you give them
  (`--url` or `CASCET_CLOUD_URL` for `cascet cloud`, the panel URL for
  `cascet team`): there is no default.
- Team mode in `cascet connect` and `@cascet/client`. It is off unless
  `CASCET_TEAM_URL`, `CASCET_TEAM_ID` and `CASCET_TEAM_KEYS` are set (all three
  or none; `CASCET_TEAM_DIR`, `CASCET_TEAM_MIN_VERSION` and `CASCET_TEAM_STRICT`
  are optional). The bridge then also checks every payment against a signed
  team policy. It trusts the admin keys you list in `CASCET_TEAM_KEYS`, and
  the admins named by a policy it already accepted unless
  `CASCET_TEAM_STRICT=1`. The policy can only make your own limits stricter:
  it adds day and month caps and an approval step for larger payments. When
  the policy or the team's status cannot be checked, nothing is paid. The
  bridge reports each payment it signs to the team's panel. In
  `@cascet/client` this is `createTeamGate` and the new `gates` option of
  `createPayingFetch`.
- `startGateway` in `@cascet/gateway` takes four optional hooks, for a program
  that runs gateways inside its own process, as CasCet Cloud does: `onReceipt`
  (called when a receipt is written or changed), `admission` (may refuse a
  call before any payment is asked for), `basePath` (the path prefix that a
  proxy in front of the gateway strips, added to the URLs the gateway
  advertises) and `upstreamFetch` (the `fetch` that reaches an http
  upstream). A gateway started without them behaves as before, and
  `cascet wrap` sets none of them.

### Mainnet status

As of 2026-12-11 no official Wrapped CSPR payment has settled on mainnet
through CasCet. Start with your smallest price, and with small buyer caps:
they are raw units, and at 673 WCSPR per USD a $0.01 call is 6730000000.

### Upgrade

Change the pinned version to `@cascet/cli@0.1.2` in every MCP host config and
every service that runs `cascet wrap`, then restart them.

## 0.1.1 (2026-11-18)

This entry was added on 2026-12-24.

### For buyers (`cascet connect`, `@cascet/client`)

- **Spending limits are required.** You say who the agent may pay
  (`CASCET_ALLOWED_PAYTO`), in which token (`CASCET_ALLOWED_ASSETS`), how much
  per call (`CASCET_MAX_PER_CALL`) and how much per session
  (`CASCET_MAX_SESSION`). A payment outside those limits is refused before
  anything is signed.
- **Tool definitions are pinned.** A tool whose definition changes is held back
  until you accept the new one.
- A remote gateway must use https. Plain `http://` is accepted only on this
  machine.
- The client never pays a contract-package payee, and it checks the network
  before it signs.
- A paid call has a deadline, 200 seconds by default in `cascet connect`. It
  also ends a response that stalls.

### For sellers (`cascet wrap`, `@cascet/gateway`)

- **Sell in several tokens.** Each token is settled by its own facilitator.
  Wrapped CSPR can settle through the hosted CSPR.cloud facilitator.
- **The paywall fails closed.** A payment can be used once, and it is saved
  before the paid tool runs. A settlement that did not answer is recorded as
  unknown, not as failed, and a restarted gateway keeps counting it.
- Payments through the hosted facilitator are checked on chain first, and
  payments still in flight count against the payer's balance.
- `publicUrl` names the public address of a gateway behind a reverse proxy.
  Each discovery resource is also served at `POST /tools/<name>`.
- A local (stdio) upstream server runs with its own environment instead of the
  gateway's.

### Under the hood

- Payments use `@x402/core`, `@x402/fetch` and `@x402/casper` 2.29.0.
  `@make-software/casper-x402` is only used in tests.
- From this version on, GitHub Actions publishes the packages from this
  repository, with npm provenance.

## 0.1.0 (2026-07-21)

The first version on npm. It is deprecated there and not supported: it is older
than the payment fixes above.
