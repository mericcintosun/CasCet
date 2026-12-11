> Historical (July 2026). Kept for the record; it does not describe CasCet today.

# BUIDL page — paste-ready block

Copy the sections below onto the DoraHacks BUIDL page. CasCet is live on both
Casper mainnet and testnet: the mainnet section below is the headline, and the
testnet section carries the full contract set with sample transactions.

## Demo video

2:43 demo: <https://youtu.be/ZwHakuOdfiw>

## Live on Casper mainnet

Real x402 payments settled on mainnet (0.5 CasCet X402 Token moved via `transfer_with_authorization`, status Success; the token's on-chain symbol is WCSPR, but it is not the official Wrapped CSPR), from both the TypeScript and the Python client:

- TypeScript client: <https://cspr.live/transaction/2c66141c324216f4966f2d565c64c55cb37047cfc86b9863717d08d1b60a3bd1>
- Python client: <https://cspr.live/transaction/754224da36db9ecaef8399e720fc04fc2bc4605b383c63964788860db25533b7>

Mainnet contract package hashes (open at `cspr.live/contract-package/<hash>`):

| Contract | Package hash |
| --- | --- |
| Cep18X402 payment token | `8dd4f1aafde3895bee3b8155f0ebb14b1c82c4effe895dfb06ea50f9bc35be41` |
| ReceiptRegistry | `f86bef35062e92d06b8171cf4131fdf557463589aca9112a348e5eb24159eb93` |
| DemoToken | `3da88daf3f276d915ea4f6734e0d4b3d4781358734c369b95de028a2c094fe74` |
| RevenueSplit | `269afcceb147db41f68f5721df7b3957e5efeefb3bedbb9deba324c3a45d09c5` |
| CascadeController | `c7e56988214c62dc5eda20b14894a7514f7388560850b6db3094758363a62189` |
| PaymentChannel | `db2dc42b76f354e7716cafea8619ae6bc85fe50bc3e73979c2360dbba1458c57` |

The five CasCet packages are locked (not upgradable); the payment token package is upgradable by the operator key.

### Cascade primitive, proven on mainnet

The `CascadeController` is not just deployed and unit-tested — a full budget-capped cascade ran live on mainnet against the DemoToken CEP-18 (cascade id 0, 100-token budget), every step verifiable on cspr.live:

| # | Description | Transaction |
| --- | --- | --- |
| 1 | **Open** a cascade with a 100-token budget cap. | [`03c9b08b…`](https://cspr.live/transaction/03c9b08b50e9999612748853e958d2668583a16ea47ddc996b587de3d3cc4c76) |
| 2 | **Root hop** — pay the analyst 40 (no parent). | [`7b293e54…`](https://cspr.live/transaction/7b293e54fdbd73e3e959c529c4a465b4c6e2c5d12eff965ac89d1593ffe72321) |
| 3 | **Child hop with 20% attribution** — 16 to the data provider, 4 flows up to the analyst. | [`999396c4…`](https://cspr.live/transaction/999396c44ad6af738000e20928faff4c49978d63571ceaaa8ba9010602d68b9a) |
| 4 | **Over-budget hop rejected** on-chain (`BudgetExceeded`, User error 5). | [`abf67205…`](https://cspr.live/transaction/abf672055e5c2fe7c6407a3ebffa1954598583724871dd35b9fe0a08434c1a09) |
| 5 | **Close + refund** the unspent 40 to the owner. | [`2c1aa62c…`](https://cspr.live/transaction/2c1aa62c6114b436e9214ac1fdfa9efbaf77c1c0a406a893e592bb9a9565d406) |

After close the controller holds zero tokens and the analyst's balance is exactly 44 (40 + the 4-token attribution) — the recursive revenue split, enforced on Casper mainnet. The run went through the contracts CLI, and the analyst and data-provider payees were two CasCet-controlled accounts; the gateway does not call the `CascadeController` yet.

## Security status

CasCet has not been externally audited. An internal multi-agent review took place on 2026-10-20, its fixes are in progress, and no external audit is scheduled. The contracts that hold funds stay out of the payment path until they are audited. Details and the reporting policy: [`SECURITY.md`](https://github.com/mericcintosun/CasCet/blob/main/SECURITY.md).

---

## Deployer / operator account (Casper Testnet)

`01dd710d5083920b20c706a92d742c7bf9162d09c96fa373bd0a67b0bf51d3f183`

<https://testnet.cspr.live/account/01dd710d5083920b20c706a92d742c7bf9162d09c96fa373bd0a67b0bf51d3f183>

## Contract package hashes (Casper Testnet)

| Contract | What it does | Package hash |
| --- | --- | --- |
| **ReceiptRegistry** | Anchors settled tool-call receipts on-chain; each carries its cascade `parent_id`. Makes it verifiable that a call was paid and how payments compose. | `hash-bdf8422b69d7bfb7581e7b2c63fbfb0fc8b23701181289411170bce5cf996f97` |
| **ReceiptRegistry (upgradable)** | Same registry with Casper native in-place upgrade; anchored state survives the upgrade. | `hash-764ed7190b69dafbc94a0148a07be85227f268a85424e7186be66cdb711b8222` |
| **RevenueSplit** | OpenZeppelin-style PaymentSplitter for CEP-18. Splits a server's earnings between payees by fixed weights, pull-based, enforced on-chain. | `hash-fa21efb406a8151d15a393bc366e51192a9ea15fd7fe23faffc54f021b32883c` |
| **CascadeController** | The budget-bounded cascade primitive: one deposit caps a whole call tree (enforced on-chain), with recursive revenue attribution up the tree. | `hash-624134336d1f63ce539ebef9c226e6c463f70a8e85b593bbc5d370520d797980` |
| **PaymentChannel** | Prepaid channels for high-frequency traffic: deposit once, authorize usage off-chain with signed vouchers, redeem/reclaim on-chain (Casper `verify_signature`). | `hash-53930d3982a5bea717ec919096cef407b71a1ce9022b241c1d94f19ca770ccb0` |
| **DemoToken (CEP-18, WCSPR-style)** | CasCet's own CEP-18 payment token used in the demos. | `hash-b3e9908b6cdbf5c565b686938994e3ac8e6749f41bcbe83615604321a0965d49` |
| **Cep18X402** *(third-party, deployed for interop)* | Reference `transfer_with_authorization` (EIP-3009) token from [make-software/casper-x402](https://github.com/make-software/casper-x402); lets a facilitator settle real x402 payments. Not authored by CasCet (see `NOTICE`). | `hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3` |

## Sample Testnet transactions (with descriptions)

| # | Description | Transaction |
| --- | --- | --- |
| 1 | **Deploy ReceiptRegistry** on Testnet. | [`632a0d75…`](https://testnet.cspr.live/transaction/632a0d756c51c18ec0804b8bec338772691dca5a981835777c6512687afe1866) |
| 2 | **Anchor a receipt** — the contracts CLI records a sample tool-call receipt with its cascade `parent_id`. | [`0f796802…`](https://testnet.cspr.live/transaction/0f79680230269c43b31528d282dc094d1f5fea000087332f6193e29361b16e4d) |
| 3 | **Real x402 settlement** — agent pays a real CEP-18 `transfer_with_authorization`; a self-hosted x402 facilitator verifies and settles (no mock). | [`0218ff4c…`](https://testnet.cspr.live/transaction/0218ff4c8d726a610a7a02168cd24941d4db07a9ca787c2fa6f89f21ac159ce7) |
| 4 | **RevenueSplit — fund** the splitter with 1000 WCSPR. | [`b7c7bbf5…`](https://testnet.cspr.live/transaction/b7c7bbf54f4dbe9375d536c50264b399191f362ce051e3a8ea2f08f86512390d) |
| 5 | **RevenueSplit — release 40%** to the second payee (400 WCSPR). | [`462b1daf…`](https://testnet.cspr.live/transaction/462b1dafa7968ad238f671fd44e6fb3e12a9ce5e9994f1a79330c1adc15a710c) |
| 6 | **RevenueSplit — release 60%** to the first payee (600 WCSPR). | [`6fc0195d…`](https://testnet.cspr.live/transaction/6fc0195ddfb9d6cd8a80eab240cf6d0f4a76c89afcea45679c0f883de9b87e3c) |
| 7 | **CascadeController — open a budget-capped cascade** with a 1000-raw-unit budget in the Cep18X402 token. | [`9bea3ea7…`](https://testnet.cspr.live/transaction/9bea3ea79762d0b8a6fe3e44a593d5943bd03b2ba86dfbfab0043ca018cb28e0) |
| 8 | **CascadeController — attribution hop**: revenue attributed up the tree to the reselling tool. | [`eb96a049…`](https://testnet.cspr.live/transaction/eb96a049692b7918a949bb2cd84982980d643e23678f490f8b851b84f0815b68) |
| 9 | **CascadeController — over-budget step rejected** on-chain (the budget rule enforced). | [`d1df6c89…`](https://testnet.cspr.live/transaction/d1df6c898bbc8edc63fca9018dd4352f40afc6cea45a20666c91dbaf28887572) |
| 10 | **Upgradable ReceiptRegistry — in-place upgrade**; the package now carries two versions and all anchored state survived. | [`0202cc29…`](https://testnet.cspr.live/transaction/0202cc298c844cb771835612ac028df978c5d8fd0e442b724bdf995c17547e34) |
| 11 | **RevenueSplit — `release` by a payee**, the entry point the `/withdraw` page calls; this one was signed with the deployer key, not through the page. | [`f7cda49c…`](https://testnet.cspr.live/transaction/f7cda49c87e1e2f13a3b8f3bb0a75ef19f57e911bdf6238f529ae43489437c21) |

## Live pages

- App / dashboard: <https://cascet.vercel.app>
- Build a config (wizard): <https://cascet.vercel.app/build>
- Withdraw revenue (Casper Wallet): <https://cascet.vercel.app/withdraw>
- On-chain economy explorer: <https://cascet.vercel.app/explorer>
- Cascade playground: <https://cascet.vercel.app/playground>

## Links

- Code: <https://github.com/mericcintosun/CasCet>
- npm: <https://www.npmjs.com/package/@cascet/cli> (`npx @cascet/cli`)
- Socials: X [`@cascet_xyz`](https://x.com/cascet_xyz) · questions and support: [GitHub issues](https://github.com/mericcintosun/CasCet/issues)
- Testing playbook: [`docs/testing-playbook.md`](../../testing-playbook.md)
- x402-MCP spec: [`docs/x402-mcp-spec.md`](../../x402-mcp-spec.md)
