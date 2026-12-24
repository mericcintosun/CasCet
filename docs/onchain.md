# CasCet on-chain addresses

Live on Casper testnet, with a public test gateway listed in the official MCP
Registry. Mainnet is not open yet and will start with invited design partners,
paid in official Wrapped CSPR. CasCet's own mainnet contracts are July 2026
demos: not in the payment path, not audited.

This page lists CasCet's contract packages and sample transactions on both
networks. A contract package is the on-chain home of a contract and its
versions. A locked package cannot get a new version, so its code can no longer
change. Open mainnet items on [cspr.live](https://cspr.live) and testnet items
on [testnet.cspr.live](https://testnet.cspr.live).

Values marked "read on 2026-12-11" come from read-only RPC calls
(`query_global_state`, `info_get_transaction`) to the public nodes
`node.mainnet.casper.network` and `node.testnet.casper.network`. Nothing was
signed or sent.

## Wrapped CSPR (the official token)

Wrapped CSPR (on-chain name "Wrapped CSPR", symbol `WCSPR`) is the official
token that the mainnet plan pays in. It is not CasCet's: CasCet does not issue
it and has no control over it.

| Network | Package hash |
| --- | --- |
| Mainnet | `8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6` |
| Testnet | `3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e` |

The public test gateway prices its tools in testnet Wrapped CSPR, and also in
CX402, CasCet's test token. Testnet payments in Wrapped CSPR are listed below:
three test settlements on 2026-11-02
([details](#why-cascet-runs-its-own-x402-facilitator)) and payments to the
public test gateway in November 2026
([table](#payments-to-the-public-test-gateway-november-2026)). CasCet has not
yet recorded a payment in Wrapped CSPR on mainnet.

## Mainnet (chain "casper")

In July 2026 CasCet installed six contract packages on mainnet as demos. None
of them is in the payment path planned for mainnet, which pays in the
official Wrapped CSPR, and none is audited. They also predate the fixes from the
October 2026 internal review (see
[`contracts/CHANGELOG.md`](../contracts/CHANGELOG.md)). Open any package at
`https://cspr.live/contract-package/<hash>`.

| Contract | Package hash | Locked (read on 2026-12-11) |
| --- | --- | --- |
| CX402, CasCet's test token | `8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41` | No: the deployer account can still upgrade it |
| ReceiptRegistry | `f86bef35062e92d06b8171cf4131fdf557463589aca9112a348e5eb24159eb93` | Yes |
| RevenueSplit | `269afcceb147db41f68f5721df7b3957e5efeefb3bedbb9deba324c3a45d09c5` | Yes |
| CascadeController | `c7e56988214c62dc5eda20b14894a7514f7388560850b6db3094758363a62189` | Yes |
| PaymentChannel | `db2dc42b76f354e7716cafea8619ae6bc85fe50bc3e73979c2360dbba1458c57` | Yes |
| DemoToken | `3da88daf3f276d915ea4f6734e0d4b3d4781358734c369b95de028a2c094fe74` | Yes |

`RevenueSplit`, `CascadeController` and `PaymentChannel` are frozen demo
deployments from July 2026: not audited, not in the payment path, no plan to
hold value.

CX402 is an instance of the reference `transfer_with_authorization` token from
[make-software/casper-x402](https://github.com/make-software/casper-x402); CasCet
did not write its code (see [`NOTICE`](../NOTICE)).

Deployer account: account hash
`b9a38c827771d6bc510dd5f1e24fee61acdd4f97f758f4d68fe1dea13a7a140d` (public key
`01c3a787…`). It installed the mainnet packages. In the July 2026 demos below it
was also the seller (`payTo` `00b9a38c…`), the facilitator's fee payer and the
receipt recorder. Read on 2026-12-11, it has a single key, so that one key can
still upgrade the CX402 package.

### CasCet's own tokens on mainnet: retired demo tokens

Both tokens CasCet installed on mainnet use the symbol `WCSPR`, but neither is
Wrapped CSPR. Both are retired demo tokens: they have no value and cannot be
redeemed, CasCet never sold or distributed them, and they are not accepted on
the payment path planned for mainnet.

| | CX402 | DemoToken |
| --- | --- | --- |
| Package hash | `8dd4f1aa…` | `3da88daf…` |
| On-chain name | "CasCet X402 Token" | "Wrapped CSPR (CasCet demo)" |
| On-chain symbol | `WCSPR` | `WCSPR` |
| Decimals | 9 | 9 |
| Total supply | 1,000,000 | 1,000,000 |
| Held by | CasCet's deployer account: 999,901; CasCet's demo buyer account `65190126…`: 99 | CasCet's deployer account: 999,956; CasCet's Buildathon account `a88a12ab…`: 44 |
| Locked | No | Yes |

How this was read (on 2026-12-11): `query_global_state` on each package gives
its lock status and its current contract. That contract's named keys `name`,
`symbol`, `decimals` and `total_supply` give the first rows, and each holder's
entry in its `balances` dictionary gives the balances. The listed balances add
up to the total supply, so no other account holds either token.

### Operator test payments in CasCet's own token (July 2026)

On 2026-07-22 CasCet paid itself twice on mainnet in CX402, to test the x402
payment flow (x402 is a protocol for paying per HTTP request). Each time,
CasCet's demo buyer authorized 0.5 CX402 to CasCet's deployer account, and the
deployer key sent the `transfer_with_authorization` and paid the gas. These
were operator test payments, not customer payments.

- TypeScript client:
  <https://cspr.live/transaction/2c66141c324216f4966f2d565c64c55cb37047cfc86b9863717d08d1b60a3bd1>,
  a paid `get_cspr_market_data` call through the gateway. Its receipt was
  anchored in the mainnet ReceiptRegistry by
  <https://cspr.live/transaction/aacc4977a1d1c7902b20f8f21ff5d931b48106a57a7a3abb5eec00bddfb350e7>.
- Python client:
  <https://cspr.live/transaction/754224da36db9ecaef8399e720fc04fc2bc4605b383c63964788860db25533b7>.

The settlement transaction is what proves a payment. A ReceiptRegistry record
is optional: the seller's gateway writes it with the seller's own recorder key,
so it shows what that gateway claimed, not that the call was paid.

### Cascade primitive, proven on mainnet

`CascadeController` caps a whole tree of paid calls with one deposit and passes
a share of each child payment up to its parent. In July 2026 CasCet ran one
cascade through its full lifecycle on mainnet with the DemoToken, using its own
accounts and the contracts CLI. The gateway does not call `CascadeController`,
and it is a frozen demo deployment: not audited, not in the payment path, no
plan to hold value.

The cascade (id 0) opened with a 100-token budget, charged a root hop and a
child hop with 20% attribution up to the parent payee, rejected an over-budget
hop, and refunded the rest on close.

| Step | On-chain effect | Transaction |
| --- | --- | --- |
| approve | allow `CascadeController` to pull the 100-token budget | [`dee851a6…`](https://cspr.live/transaction/dee851a696116407083d51b185acaf51310b128c9978fce7213a6d16cf762f5f) |
| open | deposit the 100-token budget, cascade id 0 | [`03c9b08b…`](https://cspr.live/transaction/03c9b08b50e9999612748853e958d2668583a16ea47ddc996b587de3d3cc4c76) |
| charge root | pay the analyst 40 (hop 1, no parent) | [`7b293e54…`](https://cspr.live/transaction/7b293e54fdbd73e3e959c529c4a465b4c6e2c5d12eff965ac89d1593ffe72321) |
| charge child | 20 gross: 16 to the data provider, 4 up to the analyst (20% attribution) | [`999396c4…`](https://cspr.live/transaction/999396c44ad6af738000e20928faff4c49978d63571ceaaa8ba9010602d68b9a) |
| charge (over budget) | 50 would exceed the 100 budget, so it reverts with `BudgetExceeded` (User error 5) | [`abf67205…`](https://cspr.live/transaction/abf672055e5c2fe7c6407a3ebffa1954598583724871dd35b9fe0a08434c1a09) |
| close | refund the unspent 40 to the owner | [`2c1aa62c…`](https://cspr.live/transaction/2c1aa62c6114b436e9214ac1fdfa9efbaf77c1c0a406a893e592bb9a9565d406) |

After close, `CascadeController` holds no tokens (100 in = 40 + 4 + 16 paid out
+ 40 refunded), and the analyst's balance is exactly 44: 40 from the root hop
plus the 4-token attribution from its child.

The "analyst" and "data provider" were two accounts CasCet controls (the
Buildathon account and the deployer account), not independent businesses. The
run proves the contract's accounting, not use by third parties.

## Testnet (chain "casper-test")

Open any package at `https://testnet.cspr.live/contract-package/<hash>`.

| Contract | Package hash | Locked (read on 2026-12-11) |
| --- | --- | --- |
| CX402, CasCet's test token (on-chain name "CasCet X402 Token", symbol `WCSPR`) | `cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3` | No |
| ReceiptRegistry | `bdf8422b69d7bfb7581e7b2c63fbfb0fc8b23701181289411170bce5cf996f97` | Yes |
| ReceiptRegistry (upgradable) | `764ed7190b69dafbc94a0148a07be85227f268a85424e7186be66cdb711b8222` | No |
| RevenueSplit | `fa21efb406a8151d15a393bc366e51192a9ea15fd7fe23faffc54f021b32883c` | Yes |
| CascadeController | `624134336d1f63ce539ebef9c226e6c463f70a8e85b593bbc5d370520d797980` | Yes |
| PaymentChannel | `53930d3982a5bea717ec919096cef407b71a1ce9022b241c1d94f19ca770ccb0` | Yes |
| DemoToken (on-chain name "Wrapped CSPR (CasCet demo)", symbol `WCSPR`) | `b3e9908b6cdbf5c565b686938994e3ac8e6749f41bcbe83615604321a0965d49` | Yes |

Neither CasCet token is Wrapped CSPR; testnet Wrapped CSPR is listed
[above](#wrapped-cspr-the-official-token). Testnet tokens have no value.

Operator account (testnet): public key
[`01dd710d…`](https://testnet.cspr.live/account/01dd710d5083920b20c706a92d742c7bf9162d09c96fa373bd0a67b0bf51d3f183)
(account hash `fcf6bc94…`).

### Sample testnet transactions (July 2026)

| # | What it shows | Transaction |
| --- | --- | --- |
| 1 | Install ReceiptRegistry. | [`632a0d75…`](https://testnet.cspr.live/transaction/632a0d756c51c18ec0804b8bec338772691dca5a981835777c6512687afe1866) |
| 2 | ReceiptRegistry: a sample receipt from the contracts CLI, with placeholder values (payment id `demo-root-001`, no parent). | [`0f796802…`](https://testnet.cspr.live/transaction/0f79680230269c43b31528d282dc094d1f5fea000087332f6193e29361b16e4d) |
| 3 | x402 settlement in CX402, sent by CasCet's self-hosted facilitator (the `demo-real` script). | [`0218ff4c…`](https://testnet.cspr.live/transaction/0218ff4c8d726a610a7a02168cd24941d4db07a9ca787c2fa6f89f21ac159ce7) |
| 4 | RevenueSplit: fund the splitter with 1,000 DemoToken. | [`b7c7bbf5…`](https://testnet.cspr.live/transaction/b7c7bbf54f4dbe9375d536c50264b399191f362ce051e3a8ea2f08f86512390d) |
| 5 | RevenueSplit: release the second payee's 40% share (the Buildathon account). | [`462b1daf…`](https://testnet.cspr.live/transaction/462b1dafa7968ad238f671fd44e6fb3e12a9ce5e9994f1a79330c1adc15a710c) |
| 6 | RevenueSplit: release the first payee's 60% share (the operator account). | [`6fc0195d…`](https://testnet.cspr.live/transaction/6fc0195ddfb9d6cd8a80eab240cf6d0f4a76c89afcea45679c0f883de9b87e3c) |
| 7 | CascadeController: open a budget-capped cascade in CX402. | [`9bea3ea7…`](https://testnet.cspr.live/transaction/9bea3ea79762d0b8a6fe3e44a593d5943bd03b2ba86dfbfab0043ca018cb28e0) |
| 8 | CascadeController: a charge with attribution up the tree. | [`eb96a049…`](https://testnet.cspr.live/transaction/eb96a049692b7918a949bb2cd84982980d643e23678f490f8b851b84f0815b68) |
| 9 | CascadeController: an over-budget charge rejected (User error 5). | [`d1df6c89…`](https://testnet.cspr.live/transaction/d1df6c898bbc8edc63fca9018dd4352f40afc6cea45a20666c91dbaf28887572) |
| 10 | Upgradable ReceiptRegistry: in-place upgrade from v1.1.0 to v1.2.0. | [`0202cc29…`](https://testnet.cspr.live/transaction/0202cc298c844cb771835612ac028df978c5d8fd0e442b724bdf995c17547e34) |
| 11 | RevenueSplit: `release` to the Buildathon account, signed with the operator key. | [`f7cda49c…`](https://testnet.cspr.live/transaction/f7cda49c87e1e2f13a3b8f3bb0a75ef19f57e911bdf6238f529ae43489437c21) |
| 12 | x402 settlement in CX402 signed by the Python client, sent by CasCet's self-hosted facilitator. | [`04e54a95…`](https://testnet.cspr.live/transaction/04e54a95979152f653bcab15bd999fc7ef897e783f9cafd095ebad06353b6c76) |

**Receipts and cascade links.** ReceiptRegistry stores each receipt with a
`parent_id`, so a tree of paid calls can be rebuilt from chain data alone. On
2026-07-07 one run of the cascade demo recorded five receipts in the
ReceiptRegistry `bdf8422b…`, all in block 8429246: a root, and four receipts
whose `parent_id` is that root. The registry's receipt count went from 2 to 7.
That run used mock settlements: the
transaction hashes inside those five receipts do not exist on chain. Like any
receipt, they show what the recorder claimed; only a settlement transaction
proves a payment.

**An upgrade that kept its state.** The upgradable ReceiptRegistry
(`764ed719…`) recorded a receipt with its v1.1.0 logic, and was then upgraded
in place to v1.2.0 (row 10). Read on 2026-12-11, the package holds both
contract versions, the first one disabled. The upgrade run checked that the
receipt and the totals stored before the upgrade were still there (commit
`41b7d58`). This is a testnet demo. On mainnet, every CasCet package except
the CX402 token package is locked and cannot be upgraded.

**PaymentChannel.** A prepaid channel for many small payments. The agent opens
it with one token deposit, then signs vouchers off-chain, each for the running
total it owes. The payee redeems the latest voucher on chain, and the contract
checks its signature with Casper's `verify_signature`. In the current code a
voucher signs the tag `CASCET_PAYMENT_CHANNEL_VOUCHER_V2`, the contract's own
address, the channel id and the running total, so it cannot be replayed on
another deployment or network. That came in on 2026-07-22 (commit `0ec69b7`).
The testnet package was installed earlier (commit `41b7d58`), and its vouchers
sign only the channel id and the running total. Like `RevenueSplit` and
`CascadeController`, it is a frozen demo deployment: not audited, not in the
payment path, no plan to hold value.

### Payments to the public test gateway (November 2026)

The public test gateway (`cascet.mericcintosun.com`) runs CasCet's
self-hosted facilitator. These four settlements went to its payTo
(`005a108d…`), and the facilitator's fee payer (public key `0126065e…`) paid
the gas. Test tokens have no value.

| Date | Paid | Payer | Gas consumed | Transaction |
| --- | --- | --- | --- | --- |
| 2026-11-17 | 5.85 testnet Wrapped CSPR | CasCet's demo buyer (`65190126…`) | 1.12 CSPR | [`0ab12d2b…`](https://testnet.cspr.live/transaction/0ab12d2b0cc162531a097638045aee64483323e3d056f649487c3b273795cfbc) |
| 2026-11-17 | 1 CX402 | CasCet's demo buyer (`65190126…`) | 2.69 CSPR | [`9872b474…`](https://testnet.cspr.live/transaction/9872b4744ce49fc5fec5b51ace7210b7615f2db23b01e89445fdf47ec5f7fd58) |
| 2026-11-20 | 5.85 testnet Wrapped CSPR | another account | 1.12 CSPR | [`2c41d4b8…`](https://testnet.cspr.live/transaction/2c41d4b801ce84aa7040dcd3018c1dcaa19a7fa3b5f527be40fc49e26492c470) |
| 2026-11-23 | 5.85 testnet Wrapped CSPR | another account | 1.12 CSPR | [`11ac5e9d…`](https://testnet.cspr.live/transaction/11ac5e9d46bdcd2bfa9ea838d6d2464b6fac5048bbc1b2ad3b54f2a16373951d) |

### Payments through the hosted facilitator (December 2026)

On 2026-12-24 a test gateway (`@cascet/cli@0.1.2`) sold three tools of the MCP project's
reference server for testnet Wrapped CSPR, and the hosted CSPR.cloud facilitator
(`x402-facilitator.cspr.cloud`) settled the payments. They are CasCet's first
payments in official Wrapped CSPR through it. The buyer (`65190126…`) and the
seller (`881cae32…`) are both CasCet's own test accounts, and the hosted fee
payer (public key `0202b2d6…`) paid the gas. Test tokens have no value.

| Paid | What it shows | Gas consumed | Transaction |
| --- | --- | --- | --- |
| 0.05 WCSPR | the tool runs, then the payment settles | 1.12 CSPR | [`cecd1bd2…`](https://testnet.cspr.live/transaction/cecd1bd29c20c1794d7468cdca5396e0ef6f4feba6f96eee0c72c3734d845d24) |
| 0.1 WCSPR | the payment settles before the tool starts (`settleBeforeExecute`) | 1.12 CSPR | [`12b3c4ac…`](https://testnet.cspr.live/transaction/12b3c4ac2a00911a7b852d39cdedb691fb4b93ad87e0363d9c5cea0e08125006) |
| 0.1 WCSPR | one of two payments the buyer made at the same time | 1.12 CSPR | [`3013083d…`](https://testnet.cspr.live/transaction/3013083d15e9d8ef306f7e2dffa58b18dec863f5768d221cfb1fc02db1ef577d) |
| 0.05 WCSPR | the other one, in the same block | 1.12 CSPR | [`86008408…`](https://testnet.cspr.live/transaction/86008408249a101fc16d26200218b1050c15c6153980af3d4a93eca75e23ed81) |
| 0.05 WCSPR | a payment without x402's optional `resource` field | 1.12 CSPR | [`c7a14530…`](https://testnet.cspr.live/transaction/c7a145309edc311b46bce4e3e450206df5f79f39955676e2eb77f21d7c24073c) |

Four other calls were not charged, as intended: a payment presented a second
time (`duplicate_payment`), a buyer without Wrapped CSPR (`insufficient_funds`),
a call above the buyer's own limit, and a paid tool that failed.

One thing went wrong at first. The firewall in front of the hosted facilitator
refuses any request that contains a URL with an IPv4 address (HTTP 403). So the
first two payments, to a gateway opened as `http://127.0.0.1:4411/mcp`, were
refused and not charged. The same gateway opened as `http://localhost:4411/mcp`
worked. The next release after 0.1.2 leaves such an address out of what it sends.

## Why CasCet runs its own x402 facilitator

A facilitator is the service that checks a signed x402 payment and submits it
to Casper, paying the gas. In July 2026 the Casper x402 stack renamed the
`transfer_with_authorization` settle argument from `amount` to `value` to follow
CEP-3009
([make-software/casper-x402 `3ee705ec`](https://github.com/make-software/casper-x402/commit/3ee705ec)),
and the hosted facilitator (`x402-facilitator.cspr.cloud`) moved with it.
CX402, CasCet's test token, is the earlier reference build that expects
`amount`, and the published npm SDK (`@make-software/casper-x402` 1.0.0, still
the latest on 2026-12-11) also sends `amount`. So CasCet runs its own
fee-sponsored facilitator. It builds the settlement itself and sends `amount`
or `value` according to each token's on-chain arguments, so it also settles
CEP-3009 tokens such as testnet Wrapped CSPR. Three testnet settlements in
Wrapped CSPR ran through it on 2026-11-02 and used 1.117 to 1.118 CSPR of gas
each:
[`fd667f19…`](https://testnet.cspr.live/transaction/fd667f1905175a50cb7f5dca4b23ef6bd34a8687734b371a59981bf36679b77c),
[`660784c8…`](https://testnet.cspr.live/transaction/660784c8593fa590f104862006b95240a1603dfad91f15f263b1fa6537d3f1c4) and
[`43bba5ed…`](https://testnet.cspr.live/transaction/43bba5ed2c4715bf0eb5674675f5474092c4e72a846789c47376020ecd51d974).

The same hosted fee payer (public key `0202b2d6…`, account hash `81d557c9…`) on
CX402 on testnet, before and after the rename:

- before, settled: <https://testnet.cspr.live/transaction/2ffeb8c7a9313cb1df7affc1fc50669bf0ea19be9474498e6960273ea470a8b3> (2026-07-07)
- after, `User error: 64658` (Odra `MissingArg`): <https://testnet.cspr.live/transaction/9fe35eed1042c4600b8c769386511ecbcf75b4a733f8aabf101e372389aa94ec> (2026-07-23)

CX402 takes `amount`, so a seller who accepts it needs the self-hosted
facilitator (`pnpm --filter @cascet/e2e facilitator`; see
[Run it](../examples/wrap-third-party/README.md#run-it) in the third-party
example). The official Wrapped CSPR takes `value`, so a seller who accepts it
can use either facilitator (see the
[Wrapped CSPR variant](../examples/wrap-third-party/README.md#variant-wrapped-cspr-through-the-hosted-facilitator)
of the same example). Payments settled by the hosted facilitator are listed
[above](#payments-through-the-hosted-facilitator-december-2026).

## Build and deploy the contracts

```bash
cd contracts
cargo odra test            # unit tests in Odra's mock VM (or plain cargo test)
cargo odra build           # optimized wasm in contracts/wasm
# deploy: fill contracts/.env from .env.sample, then
cargo run --bin cascet_contracts_cli -- deploy
```

The CLI deploys to the network that `contracts/.env` names, so check it before
you run the last command. A new install gets new package hashes, and gateways
and this page must then point at them. Test and build details, including
reproducible builds: [`contracts/README.md`](../contracts/README.md).
