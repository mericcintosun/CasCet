# @cascet/cloud (private, testnet first)

CasCet Cloud: hosted gateways, a team control panel, and setup and support orders, sold through CasCet's own
x402 paywall on Casper. CasCet never holds buyer funds: buyer-to-seller payments stay direct, and CasCet's own
revenue arrives as separate payments to a revenue account. The service holds no private key; its config has no
key fields.

This package is the wave0 foundation: config and flags, the SQLite schema and the hash-chained ledger, Casper-key
sign-in, agent-signed requests, a loopback proxy, and the service skeleton. The billing, hosted, teams and support
modules are stubs until their own builds land.

```sh
node packages/cloud/dist/bin.js serve --config=cloud.json   # or CASCET_CLOUD_CONFIG
node packages/cloud/dist/bin.js kek-init /path/to/kek        # 32 random bytes, 0600, never overwrites
node packages/cloud/dist/bin.js ledger-verify --config=cloud.json
```

Mainnet needs `billing.mainnet: true` and `CASCET_CLOUD_MAINNET=on`; hosted gateways are refused on mainnet. The
usage fee stays off unless `usageFee.enabled`, `CASCET_CLOUD_USAGE_FEE=on`, a positive `perCallNanoUsd` and a
`legalMemoRef` are all set. Prices in the catalog are placeholders.
