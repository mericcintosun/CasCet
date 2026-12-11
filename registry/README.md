# MCP Registry listing

[`server.json`](server.json) describes CasCet's public test server,
`casper-defi-data` (CSPR market data, tokenized RWA prices, Casper DeFi yields),
for the [official MCP Registry](https://registry.modelcontextprotocol.io) as
`io.github.mericcintosun/cascet-casper-defi-data`.

It is a **Casper testnet** listing: buyers pay per call over x402 with test
tokens that have no monetary value. The entry is a remote (`streamable-http`)
server, so it lists a public gateway URL and no npm package. The listing is
live: on 2026-12-11 the registry showed version 0.1.1, published on 2026-11-18,
with status `active` and the remote `https://cascet.mericcintosun.com/mcp`.

The [`Publish to MCP Registry`](../.github/workflows/mcp-registry.yml) workflow
publishes it. It authenticates with GitHub OIDC, so it needs no secret, and it
runs only when started by hand. Two manual steps come first.

## Step 1: host a public gateway and put its URL into server.json

The registry requires the remote URL to be publicly reachable over HTTPS, and a
remote URL can belong to only one server name.

1. On the host, clone this repository and build it
   (`pnpm install --frozen-lockfile && pnpm build`): the data server and the
   self-hosted facilitator run from the clone. Run the CLI pinned to an exact
   version, `npx -y @cascet/cli@0.1.1`. Never use 0.1.0: it is deprecated and
   unsupported, and its gateway serves every unpriced tool for free on all
   interfaces (see [`SECURITY.md`](../SECURITY.md#supported-versions)).
2. Copy [`casper-defi-data.config.json`](casper-defi-data.config.json), set
   `payTo` to the seller's account hash
   (`npx -y @cascet/cli@0.1.1 account-hash <seller-public-key-hex>`, which
   prints `00` + 64 hex), and fund the accounts as described in
   [`examples/wrap-third-party`](../examples/wrap-third-party/README.md#funding-testnet).
   For a live staking APY in `get_defi_yields`, also add
   `"env": { "CSPR_CLOUD_TOKEN": "<your cspr.cloud token>" }` to `upstream`:
   the gateway passes none of its own environment to the server. Your copy
   then holds a secret, so keep it out of git.

   The committed file is a starting point, priced only in CX402 (CasCet test
   token) at 50 CX402 per USD. The live gateway at `cascet.mericcintosun.com`
   differs: it offers official testnet Wrapped CSPR first, at 585 WCSPR per
   USD, and CX402 second. To match it, replace the `asset` block of your copy
   with this `assets` list:

   ```json
   "assets": [
     {
       "packageHash": "hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
       "name": "Wrapped CSPR",
       "symbol": "WCSPR",
       "decimals": 9,
       "version": "1",
       "tokensPerUsd": 585,
       "authorization": "cep3009-value"
     },
     {
       "packageHash": "hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3",
       "name": "CasCet X402 Token",
       "symbol": "CX402",
       "decimals": 9,
       "version": "1",
       "tokensPerUsd": 50
     }
   ]
   ```
3. Start the self-hosted facilitator next to the gateway. It listens on
   127.0.0.1:4501 and settles only payments to that seller. By default it
   settles only CX402; the `CASCET_ALLOWED_ASSETS` line below adds official
   testnet Wrapped CSPR, as the live gateway needs. Leave that line out if your
   copy takes CX402 only:

   ```bash
   CASCET_FACILITATOR_KEY=/absolute/path/to/fee-payer.pem \
   CASCET_SELLER_ACCOUNT_HASH=00<seller account hash> \
   CASCET_ALLOWED_ASSETS=hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3,hash-3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e \
   pnpm --filter @cascet/e2e facilitator
   ```

   If you also set `CASCET_FACILITATOR_TOKEN`, put the same value into
   `facilitator.apiKey` in the gateway config.
4. Start the gateway from the repository root. It stays on 127.0.0.1:4402:

   ```bash
   npx -y @cascet/cli@0.1.1 wrap path/to/your/casper-defi-data.config.json
   ```

5. Put an HTTPS reverse proxy or tunnel in front of it, for example
   `caddy reverse-proxy --from mcp.example.com --to 127.0.0.1:4402`.
   Set `"publicUrl": "https://mcp.example.com"` in the gateway config, so
   discovery and 402 challenges name the HTTPS URL and not the proxy's
   `http://` hop. Do not expose the facilitator.
6. Check that `https://mcp.example.com/.well-known/x402.json` lists the three
   priced tools, and that the `remotes` URL in `server.json` is your gateway's
   `/mcp` URL (today `https://cascet.mericcintosun.com/mcp`). Commit any change
   to `main`.

## Step 2: run the workflow

In GitHub, open **Actions → Publish to MCP Registry → Run workflow** on `main`.
The job:

1. refuses to continue while `server.json` still has the placeholder URL, if
   the URL is not `https://`, or if it does not answer an MCP `initialize`
   request with HTTP 200;
2. downloads the pinned `mcp-publisher` release and verifies its Sigstore
   signature;
3. runs `mcp-publisher validate`, logs in with `github-oidc` and publishes.

Every publish needs a new `version` in `server.json`; raise it before you run
the workflow again. To check the result:
<https://registry.modelcontextprotocol.io/v0/servers?search=cascet>.

Keep the listing honest: it stays marked as testnet until a mainnet gateway
that settles in the official Wrapped CSPR has been rehearsed, with its
transactions recorded in [`docs/onchain.md`](../docs/onchain.md). A mainnet
listing does not wait for an external audit: none is planned (see
[`SECURITY.md`](../SECURITY.md)).
