# Changelog

Changelog for `cascet_contracts` — CasCet's Odra smart contracts on Casper.

## [Unreleased]

None of this is deployed yet. Installed packages keep the code they were
installed with. On 2026-11-01, a read-only RPC check found every mainnet
package locked (not upgradable), and every testnet package listed in
`resources/` except the demo upgradable ReceiptRegistry (`hash-764ed719…`).
A locked package picks up these changes only through a fresh install, after
which gateways and docs must point at the new hashes.

### Security
- **ReceiptRegistry: `record` can no longer be bricked (M17).** `total_volume`
  was summed with U256 `+`, which panics on overflow. A recorder could push it
  near `U256::MAX`, and every later `record` would then revert, with no way
  to patch a locked package. `count` and `total_volume` now saturate.
  `total_volume` is documented as saturating at `U256::MAX` and as an
  activity indicator: amounts are what recorders asserted, summed across tokens.
- **ReceiptRegistry: two-step ownership (L39).** This mirrors odra-modules
  `Ownable2Step`. `transfer_ownership` now only proposes a new owner, and the
  proposed account completes the transfer with `accept_ownership`. Accepting
  revokes the previous owner's recorder right and grants it to the new owner,
  so a rotated key can no longer write receipts. Added
  `cancel_ownership_transfer`, `pending_owner` and the events
  `OwnershipTransferStarted`, `OwnershipTransferred`, `RecorderAuthorized`
  and `RecorderRevoked`.
- **ReceiptRegistry: id checks (L46).** `record` rejects an empty `payment_id`
  (`EmptyPaymentId`, code 5) and a receipt that is its own parent
  (`SelfParent`, code 6). A `parent_id` that is not anchored yet is still
  accepted on purpose: a gateway settles the purchases a tool makes before the
  tool call itself, so children are anchored before their parent.
- **DemoToken: CEP-18 `transfer_from` allowance (M33).** It is now built on
  odra-modules 2.9.1. Up to 2.8.2, `transfer_from` wrote the reduced allowance
  to `(owner, recipient)` instead of `(owner, spender)`. The spender's
  allowance never shrank, and the recipient gained an allowance nobody had
  granted. Our own contracts always pull with spender == recipient, so they
  were not affected.
- **RevenueSplit: share total cannot wrap (L40).** The u32 sum of shares uses
  `checked_add` and reverts with `SharesOverflow` (code 7).
- **RevenueSplit: a large balance cannot block `release`.** `releasable`
  computed `received * shares` in full, which trapped once the received total
  passed `U256::MAX / shares`. It now computes the same floor division without
  the full product.
- **CascadeController: overflow-free budget and attribution math.** `charge`
  compares `gross` with `budget - spent`, so a `gross` beyond the budget
  reverts with `BudgetExceeded` instead of an opaque overflow trap. The
  attribution cut, `gross * bps / 10_000` rounded down, is computed without
  the full product, which trapped for any `gross` above `U256::MAX / 10_000`
  even when the hop fit the budget; every hop within the budget can now be
  charged. Both changes give the same results as before wherever the old code
  did not trap.
- **Release wasm traps on integer overflow** (`overflow-checks = true`). It
  used to wrap silently while the tests panicked.
- **CLI: `anchor-demo` refuses to run on mainnet (L42).** It writes fixture
  receipts, and that already happened once on the mainnet registry.

### Changed
- Odra 2.8.2 → 2.9.1 for every `odra-*` crate, from crates.io. The odra git
  tag `2.9.0` points at the 2.8.2 commit, so do not build from git.
- Odra 2.9.1 → 2.11.0 for every `odra-*` crate (lock and `Cargo.toml`). This
  changes no deployed contract: every package in `resources/` keeps the code
  it was installed with in July 2026, which was built with Odra 2.8.2 (see the
  README), and like the rest of this section it reaches a locked package only
  through a fresh install. What a rebuild with 2.11.0 changes:
  - Every contract's wasm, which also gets smaller. A `cargo odra build`
    without embedded schemas (cargo-odra 0.1.7, wasm-opt 130) gives, against
    2.9.1: CascadeController 250,048 → 239,619 bytes, DemoToken 257,126 →
    234,936, PaymentChannel 243,312 → 234,744, ReceiptRegistry 249,193 →
    233,877, RevenueSplit 241,297 → 228,961.
  - One more export, `migrate_contract_schema`. Odra registers it as an entry
    point only during an upgrade, and only for the upgrader group. The entry
    points the contracts define are unchanged.
  - If the schemas are generated first (`cargo odra schema`), each wasm embeds
    its contract schema, and the install stores it under the
    `__contract_schema` named key.
  - Calls with malformed arguments revert with different errors (Odra 2.10.0).
    An argument that exists but has the wrong type gives `InvalidArg` instead
    of `MissingArg`. A value read as the wrong type gives the concrete
    `bytesrepr` error instead of `Formatting`.

  The 54 unit tests pass unchanged, in the mock VM and on the Casper execution
  engine against the 2.11.0 wasm. On the host side, the deploy CLI sends every
  call that returns a value or attaches CSPR (`cascade-open` and
  `cascade-charge`, for example) through Odra's proxy caller, which is now
  41 KB instead of 184 KB (Odra #714). `tools/e2e/src/odra-proxy.ts` pins the
  same file for `wrap-wcspr`.
  `cargo audit` no longer reports chrono (RUSTSEC-2026-0543), dotenv
  (RUSTSEC-2021-0141), proc-macro-error (RUSTSEC-2024-0370) or
  proc-macro-error2 (RUSTSEC-2026-0173), all of them unmaintained.
- Odra 2.11.0 → 2.12.0 for every `odra-*` crate (lock and `Cargo.toml`). Like
  the step before it, this changes no deployed contract: every package in
  `resources/` keeps the code it was installed with (built with Odra 2.8.2),
  and a locked package gets none of it without a fresh install. No contract
  code changed, only a comment and one test. What a rebuild with 2.12.0
  changes:
  - PaymentChannel: `redeem` rejects a voucher signature that has any bytes
    after it. Odra's `verify_signature` now takes exactly one serialized
    `Signature` and reverts with `CouldNotDeserializeSignature` otherwise
    (Odra #915). Up to 2.11.0 it ignored the extra bytes, so a valid 65-byte
    signature with bytes appended was still paid, and every deployed
    PaymentChannel still does that. `casper_types::crypto::sign(..).to_bytes()`
    gives exactly the accepted encoding; nothing in this repository signs
    vouchers outside the contract's tests. The test
    `malformed_signature_bytes_are_rejected` now pins the new rule.
  - Every contract's wasm, by a few hundred bytes. A `cargo odra build`
    without embedded schemas (cargo-odra 0.1.7, wasm-opt 130) gives, against
    2.11.0: CascadeController 239,619 → 239,877 bytes, DemoToken 234,936 →
    235,292, PaymentChannel 234,744 → 235,038, ReceiptRegistry 233,877 →
    234,137, RevenueSplit 228,961 → 229,250. Each wasm exports the same entry
    points and imports the same host functions as with 2.11.0.
  - Nothing in the entry points, their arguments, the events, the error codes
    or the storage layout. The generated schemas differ only in the Odra
    version they name and in the `redeem` description. The CEP-18 token
    code that DemoToken wraps (odra-modules `Cep18`) has no change, so
    DemoToken behaves as before.
  - RevenueSplit: `payee(index)` reads the list length before the item (Odra
    #828). An index past the end reverts as it did.

  The 54 unit tests pass in the mock VM and on the Casper execution engine
  against the 2.12.0 wasm. On the host side:
  - The deploy CLI (odra-cli 2.12.0) reads every amount in one notation: a
    plain whole number is taken as it is, and `20cspr` or `2.5 cspr` means
    CSPR. A decimal without the suffix, such as `--gas 2.5`, is now refused.
    The commands documented here pass whole numbers and are not affected.
  - Odra's proxy caller, which the CLI uses for calls that return a value or
    attach CSPR, is 40,824 bytes instead of 41,012. One step changed (Odra
    #941): CSPR that is already in the account's cargo purse when a call
    starts goes back to the account's main purse, where the call used to
    revert. `tools/e2e/src/odra-proxy.ts` pins the new file for `wrap-wcspr`.
    A testnet wrap with it consumed 0.9836 CSPR, the same as with the 2.11.0
    file, so the gas estimate and limits stay as they are.
  - Livenet connects to the event stream before it sends a transaction, so a
    wrong `ODRA_CASPER_LIVENET_EVENTS_URL` now fails before anything is sent.
    It also sends `CSPR_CLOUD_AUTH_TOKEN`, when set, to the node and the event
    stream.
  - `Cargo.lock` gains odra-casper-signing and odra-casper-account-manager
    (multisig accounts in the CLI) and, for the first one's CSPR.cloud
    client, ureq 3.5.2 with ureq-proto 0.7.2, utf8-zero 0.8.1, webpki-roots
    1.0.12 and base64 0.23.1. All of them are host-side only. No other crate
    changed version, and `cargo audit` reports nothing new.
- `REGISTRY_VERSION` 1.2.0 → 2.0.0, because `transfer_ownership` changed meaning.
- `Cargo.lock` is tracked so builds are reproducible (L44). Updated in the lock:
  h2, rustls, rustls-webpki and tokio (host-side CLI only, RUSTSEC fixes),
  url 2.5.8 → 2.5.9 with form_urlencoded 1.2.2 → 1.2.3 (host-side CLI only,
  RUSTSEC-2026-0592), spin 0.9.8 (yanked) → 0.9.9, serde_json 1.0.150 →
  1.0.157 (RUSTSEC-2026-0649 and RUSTSEC-2026-0650; it brings in foldhash
  0.2.0) and the yanked clipboard-win 5.4.1 → 5.4.3 (Windows-only, through
  odra-cli and rustyline). Still open: RUSTSEC-2026-0387 in crypto-bigint
  0.5.5 and RUSTSEC-2026-0620 in curve25519-dalek 4.1.3, which both come in
  through casper-types and need an upstream release. RUSTSEC-2026-0620 is a
  bug in the AVX-512 backend, which only x86_64 host builds on a nightly
  compiler can use; the wasm contracts are not affected.
- The wasm artifacts built on 2026-07-22, minutes before the mainnet deploy
  run last wrote `resources/casper-contracts.toml`, are reproduced byte for
  byte from commit `4e00541` with the Odra 2.8.2 lock. The README lists their
  hashes and explains why the bytes a node stores differ (L44).
- PaymentChannel: `redeem` documents the signature encoding (L128). A voucher
  signature is a 65-byte casper-types `Signature`: tag `0x01` (Ed25519) or
  `0x02` (Secp256k1), then 64 bytes over the raw voucher message (Secp256k1:
  ECDSA over SHA-256 of it, `r || s`, low-S). Undecodable bytes revert with
  `CouldNotDeserializeSignature`, a wrong signature with `InvalidVoucher`.
- ReceiptRegistry docs: parent links can form cycles (`A` names a parent `B`
  that is not anchored yet, then `B` names `A`), so readers that walk them must
  track visited ids.
- CLI header: `scenario release --payee` takes an `account-hash-…` string, not
  a public key (I02).
- Formatted with rustfmt; `cargo fmt --check` and
  `cargo clippy --all-targets` are clean.
- `rust-toolchain` (plain text) → `rust-toolchain.toml`. The channel is
  unchanged, the wasm target and rustfmt/clippy are added, and the wasm is
  byte-identical. The plain-text file is what Dependabot's cargo job failed on
  (L72, I03).

### Tests
- 13 → 54 unit tests. New coverage:
  - DemoToken, which had no tests (L130).
  - Regression tests for the July 2026 fixes: C1 voucher binding across
    deployments and channel ids, C2 checks-effects-interactions against a
    re-entrant token, and C4 channel durations.
  - Budget, attribution and revenue-split invariants over deterministic
    pseudo-random runs.
  - Arithmetic edges: a `U256::MAX` cascade budget charged with huge child
    hops, a `U256::MAX` revenue split, and the shared floor-division helper
    against the plain formula.
  - Golden vectors for the voucher byte layout and for voucher signatures
    with fixed Ed25519 and Secp256k1 keys, cross-checked with Node's crypto.
  - Every error code the five contracts define or re-expose, including the
    exact error for undecodable voucher signatures.
- The tests now pay with `DemoToken`, the token that is actually deployed,
  instead of odra-modules' `Cep18`, and sign vouchers with the test
  environment's own account keys. As a result `cargo odra test -b casper`
  runs them on the Casper execution engine against the built wasm (with
  overflow checks). 52 of the 54 run there; the two `*_mockvm_only` reentrancy
  tests need a test-only token that has no wasm, so on that engine they return
  early.

## [0.1.0] - 2026-07
### Added
- **ReceiptRegistry** — anchors settled tool-call receipts on-chain, each carrying
  its cascade `parent_id`; permissioned recorders, duplicate protection, events,
  `total_volume`, and a Casper-native in-place upgrade (v1.1.0 → v1.2.0).
- **RevenueSplit** — OpenZeppelin-style PaymentSplitter for CEP-18; fixed weights,
  pull-based `release`, enforced on-chain.
- **CascadeController** — budget-bounded cascades: one deposit caps a whole call
  tree (over-budget hops rejected on-chain) with recursive revenue attribution.
- **PaymentChannel** — prepaid channels; off-chain signed vouchers redeemed on-chain
  via Casper `verify_signature`.
- **DemoToken** — a deployable CEP-18 (WCSPR-style) payment token for the demos.
- 13/13 unit tests against a real CEP-18 in Odra's mock VM (`cargo odra test`).

### Security (2026-07-22 internal review, before the mainnet install)
- **PaymentChannel (C1):** vouchers are now
  `DOMAIN || contract package hash || channel_id || cumulative`, so a voucher
  cannot be replayed on another deployment. This breaks the earlier
  `channel_id || cumulative` format: off-chain signers must use the new layout.
- **CascadeController (C2):** `charge` follows checks-effects-interactions.
- **PaymentChannel (C4):** `checked_add` expiration and a 1 s minimum duration.
- **ReceiptRegistry (C6):** added `transfer_ownership`. `REGISTRY_VERSION` was
  left at 1.2.0.
