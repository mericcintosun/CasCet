import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";
import { cascetConfigSchema, DEFAULT_FACILITATOR_URL, facilitatorFor, isKnownCep3009Asset, KNOWN_CEP3009_ASSETS } from "@cascet/core";
import { balanceItemKey, dictionaryAddress, hostedPreflightAssets, requirementExtra, usedNonceItemKey, type RpcFetch } from "@cascet/gateway";
import {
  eip712DomainOf,
  eventAccounts,
  MAINNET_WCSPR,
  mainnetWcsprConfigInput,
  parseEventSchemas,
  probeMainnetWcspr,
  ProbeUsageError,
  READ_ONLY_RPC_METHODS,
  readOnlyFetch,
  TESTNET_V8_WASM_SHA256,
  type ProbeDeps,
} from "./probe-mainnet-wcspr.js";
import { replayFetch, rpcError, rpcResult } from "./test-helpers.js";
import {
  MAINNET_WCSPR_CONTRACT_HASH,
  mainnetHolderByNode,
  mainnetStatus,
  mainnetWcsprBalances,
  mainnetWcsprContract,
  mainnetWcsprEvents,
  mainnetWcsprNamedValues,
  mainnetWcsprPackage,
} from "./wcspr-mainnet-fixtures.js";

const NODE = "https://node.mainnet.casper.network/rpc";
const PACKAGE = MAINNET_WCSPR.packageHash;
const CONTRACT = MAINNET_WCSPR_CONTRACT_HASH;
const WASM = mainnetWcsprContract.contract_wasm_hash.replace("contract-wasm-", "");
const namedKey = (name: string) => mainnetWcsprContract.named_keys.find(nk => nk.name === name)!.key;
const BALANCES = namedKey("balances");
const USED_NONCES = namedKey("used_nonces");
/** The first account the recorded events credit (#0 Mint), and the one of #87. */
const FIRST_HOLDER = "1ef371ec8f3626883a90a68c400672df0e988c0f76e7fd28beedfdb283a05bd4";
const LATER_HOLDER = "65cccce15b39fb90aecaf82281e1fc9aa7f5e26a56e3211cfb299ea62be41c74";
/** A stand-in wasm (magic and version only); the recorded one is 334,419 bytes. */
const FAKE_WASM = "0061736d01000000";
const FAKE_WASM_SHA256 = createHash("sha256").update(Buffer.from(FAKE_WASM, "hex")).digest("hex");
const NOT_FOUND = rpcError(-32003, "Query failed", "value was not found in the global state");
const DOMAIN_LINE = `EIP-712 domain buyers sign over: {"name":"Wrapped CSPR","version":"1","chain_name":"casper:casper","contract_package_hash":"0x${PACKAGE}"}`;
const ascending = (indexes: readonly number[]) => [...indexes].sort((a, b) => a - b);

// --- CES bytes, for events and schemas the recording does not have ---
const u32 = (n: number) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(n);
  return out;
};
const str = (text: string) => Buffer.concat([u32(Buffer.byteLength(text)), Buffer.from(text)]);
const accountKey = (hash: string) => Buffer.concat([Buffer.from([0]), Buffer.from(hash, "hex")]);
const u256 = (value: bigint) => {
  const bytes: number[] = [];
  for (let v = value; v > 0n; v >>= 8n) bytes.push(Number(v & 0xffn));
  return Buffer.from([bytes.length, ...bytes]);
};
function cesEvent(name: string, ...fields: Buffer[]): string {
  const body = Buffer.concat([str(`event_${name}`), ...fields]);
  return Buffer.concat([u32(body.length), body]).toString("hex");
}
/** A CES schema value: event name → [field, CLType bytes]. */
function schemaBytes(schemas: Record<string, Array<[string, number[]]>>): string {
  const parts: Buffer[] = [u32(Object.keys(schemas).length)];
  for (const [event, fields] of Object.entries(schemas)) {
    parts.push(str(event), u32(fields.length));
    for (const [field, type] of fields) parts.push(str(field), Buffer.from(type));
  }
  return Buffer.concat(parts).toString("hex");
}
const KEY = [11];
const LIST_U8 = [14, 3];
const U256 = [7];

/** A mainnet node's state, from the recording; tests change parts of it. */
interface Chain {
  status: Record<string, unknown>;
  pkg: typeof mainnetWcsprPackage;
  contract: typeof mainnetWcsprContract;
  named: Record<string, unknown>;
  wasm: string;
  events: Record<number, string>;
  /** CLValues by dictionary address. */
  items: Map<string, unknown>;
  /** Overrides the node's derivation of `state_get_dictionary_item` by URef. */
  nodeAddress?: (seed: string, itemKey: string) => string;
  /** The event indexes read, in order. */
  eventsRead: number[];
}

function recordedChain(): Chain {
  const items = new Map<string, unknown>();
  for (const [account, value] of Object.entries(mainnetWcsprBalances)) items.set(dictionaryAddress(BALANCES, balanceItemKey(account)), value);
  return {
    status: structuredClone(mainnetStatus),
    pkg: structuredClone(mainnetWcsprPackage),
    contract: structuredClone(mainnetWcsprContract),
    named: structuredClone(mainnetWcsprNamedValues),
    wasm: FAKE_WASM,
    events: { ...mainnetWcsprEvents },
    items,
    eventsRead: [],
  };
}

/** Routes for replayFetch: a node answering from `chain` as a mainnet node does. */
function fakeNode(chain: Chain) {
  const stored = (value: unknown) => rpcResult({ api_version: "2.0.0", stored_value: value, merkle_proof: "" });
  return {
    info_get_status: () => rpcResult(chain.status),
    query_global_state: (params: Record<string, unknown>) => {
      const key = String(params["key"]);
      const path = (params["path"] as string[] | undefined) ?? [];
      const urefs = new Map(chain.contract.named_keys.map(nk => [nk.key, nk.name]));
      if (key === `hash-${PACKAGE}`) return stored({ ContractPackage: chain.pkg });
      if (key === `hash-${CONTRACT}`) {
        if (path.length === 0) return stored({ Contract: chain.contract });
        const value = chain.named[path[0]!];
        return value === undefined ? NOT_FOUND : stored({ CLValue: value });
      }
      if (key === `hash-${WASM}`) return stored({ ContractWasm: { bytes: chain.wasm } });
      if (urefs.has(key)) {
        const value = chain.named[urefs.get(key)!];
        return value === undefined ? NOT_FOUND : stored({ CLValue: value });
      }
      const item = chain.items.get(key);
      return item === undefined ? NOT_FOUND : stored({ CLValue: item });
    },
    state_get_dictionary_item: (params: Record<string, unknown>) => {
      const id = params["dictionary_identifier"] as {
        ContractNamedKey?: { key: string; dictionary_name: string; dictionary_item_key: string };
        URef?: { seed_uref: string; dictionary_item_key: string };
      };
      if (id.ContractNamedKey) {
        assert.equal(id.ContractNamedKey.key, `hash-${CONTRACT}`);
        assert.equal(id.ContractNamedKey.dictionary_name, "__events");
        const index = Number(id.ContractNamedKey.dictionary_item_key);
        chain.eventsRead.push(index);
        const bytes = chain.events[index];
        return bytes === undefined ? NOT_FOUND : rpcResult({ dictionary_key: `dictionary-${"e".repeat(64)}`, stored_value: { CLValue: { cl_type: { List: "U8" }, bytes, parsed: null } } });
      }
      const { seed_uref: seed, dictionary_item_key: itemKey } = id.URef!;
      const address = dictionaryAddress(seed, itemKey);
      const item = chain.items.get(address);
      if (item === undefined) return NOT_FOUND;
      return rpcResult({ dictionary_key: chain.nodeAddress?.(seed, itemKey) ?? address, stored_value: { CLValue: item } });
    },
  };
}

/** Run the probe against `chain`; `calls` lists every RPC call as "<method>[ <key>]". */
async function probe(argv: string[], chain: Chain = recordedChain(), deps: Partial<ProbeDeps> = {}) {
  const calls: string[] = [];
  const lines: string[] = [];
  const code = await probeMainnetWcspr(argv, {
    fetchImpl: replayFetch(fakeNode(chain), calls),
    log: line => lines.push(line),
    referenceWasmSha256: FAKE_WASM_SHA256,
    randomNonce: () => "77".repeat(32),
    ...deps,
  });
  return { code, calls, lines, chain };
}

const statuses = (lines: readonly string[]) => lines.map(line => /^(ok|warn|fail|info)\b/.exec(line)?.[1]).filter(Boolean);
const withStatus = (lines: readonly string[], status: string) => lines.filter(line => line.startsWith(`${status.padEnd(4)}  `)).map(line => line.slice(6));

describe("probe-mainnet-wcspr: a mainnet Wrapped CSPR config for the hosted facilitator", () => {
  test("names the official mainnet token CasCet knows as CEP-3009", () => {
    assert.deepEqual(KNOWN_CEP3009_ASSETS["casper:casper"], [MAINNET_WCSPR.packageHash]);
    assert.equal(mainnetWcsprContract.contract_package_hash, `contract-package-${MAINNET_WCSPR.packageHash}`);
  });

  test("parses with the hosted facilitator and the gateway's preflight on, and gives the domain buyers sign over", () => {
    const input = mainnetWcsprConfigInput(NODE);
    // An explicit rate: from 0.1.2 the gateway refuses a casper:casper asset without one.
    assert.equal(input.asset?.tokensPerUsd, 673);
    const cfg = cascetConfigSchema.parse(input);
    assert.equal(cfg.network, "casper:casper");
    assert.equal(cfg.asset.tokensPerUsd, 673);
    assert.equal(cfg.asset.packageHash, MAINNET_WCSPR.packageHash);
    assert.ok(isKnownCep3009Asset(cfg.network, cfg.asset.packageHash));
    assert.equal(cfg.asset.authorization, "cep3009-value");
    assert.equal(facilitatorFor(cfg, cfg.asset).url, DEFAULT_FACILITATOR_URL);
    assert.equal(facilitatorFor(cfg, cfg.asset).authScheme, "raw");
    assert.equal(cfg.settlement.nodeUrl, NODE);
    // With settlement.nodeUrl the gateway preflights every payment the hosted facilitator settles.
    assert.deepEqual(hostedPreflightAssets(cfg).map(asset => asset.id), ["wcspr"]);
    const extra = requirementExtra(cfg.asset);
    assert.deepEqual([extra["name"], extra["symbol"], extra["version"], extra["decimals"]], ["Wrapped CSPR", "WCSPR", "1", "9"]);
    assert.deepEqual(eip712DomainOf(cfg), {
      name: "Wrapped CSPR",
      version: "1",
      chain_name: "casper:casper",
      contract_package_hash: `0x${MAINNET_WCSPR.packageHash}`,
    });
  });
});

describe("probe-mainnet-wcspr: reads only", () => {
  test("its RPC transport refuses every method but the three reads, before any request", async () => {
    const sent: string[] = [];
    const base: RpcFetch = async (_url, init) => {
      sent.push(init.body);
      return { ok: true, status: 200, text: async () => JSON.stringify(rpcResult({})) };
    };
    const guarded = readOnlyFetch(base);
    const init = (body: string) => ({ method: "POST", headers: {}, body, signal: AbortSignal.timeout(1_000) });
    for (const method of ["account_put_transaction", "account_put_deploy", "speculative_exec_txn", "info_get_deploy"]) {
      await assert.rejects(guarded(NODE, init(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: {} }))), /the probe only reads: it refuses the RPC method/);
    }
    await assert.rejects(guarded(NODE, init("not json")), /refuses the RPC method undefined/);
    assert.deepEqual(sent, []);
    for (const method of READ_ONLY_RPC_METHODS) await guarded(NODE, init(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: {} })));
    assert.equal(sent.length, 3);
    assert.deepEqual([...READ_ONLY_RPC_METHODS].sort(), ["info_get_status", "query_global_state", "state_get_dictionary_item"]);
  });
});

describe("probe-mainnet-wcspr: on the answers recorded on 2026-12-11", () => {
  test("every check passes: version 3, cep3009-value, name and chain_name, the domain, the event schema, a holder, the TokenProbe", async () => {
    const { code, calls, lines, chain } = await probe(["--events", "4"]);
    assert.equal(code, 0, lines.join("\n"));
    assert.equal(lines[0], `Wrapped CSPR hash-${PACKAGE} on ${NODE} (read-only)`);
    assert.equal(lines.at(-1), "15 ok, 0 warnings, 0 failures");
    assert.deepEqual(withStatus(lines, "ok"), [
      `latest enabled contract: version 3, contract-${CONTRACT}, as recorded on 2026-12-11`,
      "transfer_with_authorization(from: Key, to: Key, value: U256, valid_after: U64, valid_before: U64, nonce: List<U8>, public_key: PublicKey, signature: List<U8>): cep3009-value, the style the hosted facilitator settles",
      `dictionaries: balances ${BALANCES}, used_nonces ${USED_NONCES}`,
      'name "Wrapped CSPR" (the EIP-712 domain name)',
      'chain_name "casper:casper" (the EIP-712 domain chain_name)',
      "decimals 9",
      'symbol "WCSPR"',
      `wasm sha256 ${FAKE_WASM_SHA256} (8 bytes) is testnet WCSPR v8's, which accepted signatures over EIP-712 version "1" (testnet settles of 2026-11-02)`,
      "a casper:casper config with this asset and the hosted facilitator parses, and the gateway preflights it (settlement.nodeUrl)",
      DOMAIN_LINE,
      "event schema: AuthorizationUsed(authorizer: Key, nonce: List<U8>), AuthorizationCanceled(authorizer: Key, nonce: List<U8>), Transfer(sender: Key, recipient: Key, amount: U256), as the preemption check decodes them",
      `balances entry of account-hash-${FIRST_HOLDER} (event #0 Mint): item key AB7zceyPNiaIOpCmjEAGct8OmIwPduf9KL7t/bKDoFvU, dictionary-c37bf2b4c0e4bf2f8b854640f9a5ac1398f6d5ec7a3629731db3ba6058d537f3, 4420933388574 (4420.933388574 WCSPR)`,
      "the node derives the same address from the balances URef and the item key, with the same balance",
      'TokenProbe (the hosted preflight\'s reads): style cep3009-value, name "Wrapped CSPR", chain_name "casper:casper", a random nonce of account-hash-1ef371ec… unused',
      "TokenProbe reads the same balance of account-hash-1ef371ec…: 4420933388574",
    ]);
    const info = withStatus(lines, "info");
    assert.ok(info.includes("node: chain casper, build 2.2.4-37153d5, block 9872233 (2026-12-11T01:10:12.554Z), state root cda84acaa14093c214b5c61fea65c8f9088590964d5b5d18b2c02eb4a7ad4b2a"));
    assert.ok(info.some(line => line.startsWith("package lock status Unlocked (the holder of its access key can add a contract version); groups constructor_group (0 users), upgrader_group (0 users)")));
    assert.ok(info.some(line => line.startsWith("entry points (21): allowance, approve, authorization_state,") && line.includes("init (constructor_group only)")));
    assert.ok(info.includes("no `version` named key: the EIP-712 domain version is not stored on-chain"));
    assert.ok(info.includes("total_supply 3800112372983035 (3800112.372983035 WCSPR), CES version \"1.1\", 623777 events"));
    assert.ok(info.some(line => line.startsWith("other events: Burn(owner: Key, amount: U256), DecreaseAllowance(") && line.includes("Deposit(account: Key, value: U256)")));
    assert.ok(info.includes("events #623773-#623776: Withdrawal 2, Burn 1, Transfer 1"));
    assert.ok(info.at(-1)!.startsWith("no AuthorizationUsed among them"));
    // Reads only, at the recorded state root except the TokenProbe's (the latest state, as the gateway reads).
    assert.ok(calls.every(call => READ_ONLY_RPC_METHODS.includes(call.split(" ")[0]!)), calls.join("\n"));
    // The holder search reads the first batch of events (#0 credits a holder), then the latest four.
    assert.deepEqual(ascending(chain.eventsRead.slice(0, 8)), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(ascending(chain.eventsRead.slice(8)), [623773, 623774, 623775, 623776]);
  });

  test("against the real reference wasm the stand-in is not testnet v8's: version \"1\" is then unconfirmed, a warning", async () => {
    const { code, lines } = await probe(["--events", "4"], recordedChain(), { referenceWasmSha256: TESTNET_V8_WASM_SHA256 });
    assert.equal(code, 0);
    assert.deepEqual(withStatus(lines, "warn"), [
      `wasm sha256 ${FAKE_WASM_SHA256} (8 bytes) differs from testnet WCSPR v8's (89461d73…): version "1" is unconfirmed for this contract`,
      `${DOMAIN_LINE} (version "1" unconfirmed)`,
    ]);
    assert.equal(lines.at(-1), "13 ok, 2 warnings, 0 failures");
  });

  test("a version named key, when there is one, is the domain version", async () => {
    const chain = recordedChain();
    chain.contract.named_keys.push({ name: "version", key: `uref-${"9".repeat(64)}-007` });
    chain.named["version"] = { cl_type: "String", bytes: "0100000032", parsed: "2" };
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 1);
    assert.deepEqual(withStatus(lines, "fail"), ['version "2", not "1": the gateway\'s asset.version must equal it']);
    assert.deepEqual(withStatus(lines, "warn"), [`${DOMAIN_LINE} (version "1" unconfirmed)`]);
  });
});

describe("probe-mainnet-wcspr: what fails, and what only warns", () => {
  test("a newer contract version is a warning to check everything again", async () => {
    const chain = recordedChain();
    chain.pkg.versions[2]!.contract_version = 4;
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 0);
    assert.deepEqual(withStatus(lines, "warn"), [
      `the latest enabled contract is version 4 (contract-${CONTRACT}), not version 3 as recorded on 2026-12-11: check every result below, then update MAINNET_WCSPR`,
    ]);
  });

  test("transfer_with_authorization taking `amount` (legacy-amount) fails: the hosted facilitator cannot settle it", async () => {
    const chain = recordedChain();
    const twa = chain.contract.entry_points.find(ep => ep.name === "transfer_with_authorization")!;
    twa.args.find(arg => arg.name === "value")!.name = "amount";
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 1);
    const fails = withStatus(lines, "fail");
    assert.match(fails[0]!, /^transfer_with_authorization\(from: Key, to: Key, amount: U256, .*\): legacy-amount, not cep3009-value; the hosted facilitator cannot settle this token$/);
    assert.match(fails[1]!, /^TokenProbe \(the hosted preflight's reads\): style legacy-amount, /);
  });

  test("another on-chain name or chain_name fails, and so does the domain built from the config", async () => {
    const chain = recordedChain();
    chain.named["name"] = { cl_type: "String", bytes: "", parsed: "Wrapped CSPR v2" };
    chain.named["chain_name"] = { cl_type: "String", bytes: "", parsed: "casper" };
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 1);
    const fails = withStatus(lines, "fail");
    assert.deepEqual(fails.slice(0, 2), [
      'name is "Wrapped CSPR v2", not "Wrapped CSPR": the gateway\'s asset.name must equal it',
      'chain_name is "casper", not "casper:casper": buyers sign over the network as chain_name',
    ]);
    assert.ok(fails.some(line => line.startsWith("EIP-712 domain buyers sign over: ") && line.endsWith(" (its name or chain_name differs from the chain's)")));
    assert.ok(fails.some(line => line.startsWith('TokenProbe (the hosted preflight\'s reads): style cep3009-value, name "Wrapped CSPR v2", chain_name "casper"')));
  });

  test("an event schema the preemption check cannot decode fails, and so does an unreadable one", async () => {
    const chain = recordedChain();
    chain.named["__events_schema"] = {
      ...mainnetWcsprNamedValues.__events_schema,
      bytes: schemaBytes({
        AuthorizationCanceled: [["authorizer", KEY], ["nonce", LIST_U8]],
        AuthorizationUsed: [["authorizer", KEY], ["nonce", [15, 32, 0, 0, 0]]],
        Transfer: [["from", KEY], ["to", KEY], ["value", U256]],
      }),
    };
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 1);
    assert.deepEqual(withStatus(lines, "fail"), [
      "event AuthorizationUsed is (authorizer: Key, nonce: ByteArray<32>), not (authorizer: Key, nonce: List<U8>): the preemption check cannot decode it",
      "event Transfer is (from: Key, to: Key, value: U256), not (sender: Key, recipient: Key, amount: U256): the preemption check cannot decode it",
    ]);
    chain.named["__events_schema"] = { ...mainnetWcsprNamedValues.__events_schema, bytes: mainnetWcsprNamedValues.__events_schema.bytes.slice(0, -2) };
    const truncated = await probe(["--events", "4"], chain);
    assert.deepEqual(withStatus(truncated.lines, "fail"), [
      "the __events_schema named key is missing or unreadable; the preemption check cannot rely on the token's events",
    ]);
  });

  test("the holder search skips an account without an entry; when no credited account has one, the derivation fails", async () => {
    const chain = recordedChain();
    chain.events = { 0: mainnetWcsprEvents[0]!, 3: mainnetWcsprEvents[87]! };
    chain.items.delete(dictionaryAddress(BALANCES, balanceItemKey(FIRST_HOLDER)));
    const found = await probe(["--events", "4"], chain);
    assert.equal(found.code, 0, found.lines.join("\n"));
    assert.ok(withStatus(found.lines, "ok").some(line => line.startsWith(`balances entry of account-hash-${LATER_HOLDER} (event #3 Mint): item key AGXMzOFbOfuQrsr4IoHh/Jqn9eJqVuMhHPspnqYr5Bx0, `)));

    chain.items.clear();
    const none = await probe(["--events", "4"], chain);
    assert.equal(none.code, 1);
    assert.deepEqual(withStatus(none.lines, "fail"), [
      "no account the token's first events credit (2 tried) has a balances entry at the derived address: the balances item key derivation does not match",
    ]);
  });

  test("the node deriving another address from the balances URef and the item key fails", async () => {
    const chain = recordedChain();
    chain.nodeAddress = () => `dictionary-${"0".repeat(64)}`;
    const { code, lines } = await probe(["--events", "4"], chain);
    assert.equal(code, 1);
    assert.deepEqual(withStatus(lines, "fail"), [
      `the node derives dictionary-${"0".repeat(64)} ("4420933388574") from the balances URef and the item key, not dictionary-c37bf2b4c0e4bf2f8b854640f9a5ac1398f6d5ec7a3629731db3ba6058d537f3`,
    ]);
  });

  test("--holder checks that account instead of searching the events; one without an entry is a warning", async () => {
    const { code, lines, chain } = await probe(["--holder", `account-hash-${LATER_HOLDER}`, "--events", "4"]);
    assert.equal(code, 0, lines.join("\n"));
    assert.ok(withStatus(lines, "ok").some(line => line.startsWith(`balances entry of account-hash-${LATER_HOLDER} (--holder): `)));
    assert.deepEqual(ascending(chain.eventsRead), [623773, 623774, 623775, 623776]);

    const nobody = await probe([`--holder=00${"cd".repeat(32)}`, "--events", "4"]);
    assert.equal(nobody.code, 0);
    assert.match(withStatus(nobody.lines, "warn")[0]!, new RegExp(`^account-hash-${"cd".repeat(32)} has no balances entry at dictionary-[0-9a-f]{64} \\(no WCSPR, or a wrong derivation\\); pass a --holder that holds WCSPR$`));
  });

  test("an AuthorizationUsed among the latest events: its Transfer must follow and its used_nonces entry must sit at the derived address", async () => {
    const payer = "ab".repeat(32);
    const payee = "cd".repeat(32);
    const nonce = "5a".repeat(32);
    const chain = recordedChain();
    const length = 623777;
    chain.events[length - 2] = cesEvent("AuthorizationUsed", accountKey(payer), Buffer.concat([u32(32), Buffer.from(nonce, "hex")]));
    chain.events[length - 1] = cesEvent("Transfer", accountKey(payer), accountKey(payee), u256(1_000_000n));
    const usedAt = dictionaryAddress(USED_NONCES, usedNonceItemKey(payer, nonce));
    chain.items.set(usedAt, { cl_type: "Bool", bytes: "01", parsed: true });
    const paid = await probe(["--events", "4"], chain);
    assert.equal(paid.code, 0, paid.lines.join("\n"));
    assert.ok(withStatus(paid.lines, "info").includes("events #623773-#623776: Transfer 2, AuthorizationUsed 1, Withdrawal 1"));
    assert.deepEqual(withStatus(paid.lines, "ok").slice(-2), [
      "event #623775: AuthorizationUsed by account-hash-abababab… is followed by its Transfer",
      `event #623775: used_nonces item key ${usedNonceItemKey(payer, nonce)}, ${usedAt}; the node derives ${usedAt}, value true`,
    ]);

    chain.events[length - 1] = cesEvent("Transfer", accountKey(payee), accountKey(payer), u256(1_000_000n));
    chain.items.delete(usedAt);
    const unpaired = await probe(["--events", "4"], chain);
    assert.equal(unpaired.code, 1);
    assert.deepEqual(withStatus(unpaired.lines, "fail"), [
      "event #623775: AuthorizationUsed by account-hash-abababab… is NOT followed by its Transfer",
      `event #623775: used_nonces item key ${usedNonceItemKey(payer, nonce)}, ${usedAt}; the node has no such entry`,
    ]);
  });

  test("a testnet node is refused before anything else is read", async () => {
    const chain = recordedChain();
    chain.status = { ...chain.status, chainspec_name: "casper-test" };
    const { code, calls, lines } = await probe([], chain);
    assert.equal(code, 1);
    assert.deepEqual(calls, ["info_get_status"]);
    assert.deepEqual(lines.slice(1), [
      'fail  --node serves the chain "casper-test", not Casper mainnet ("casper"); give --node a mainnet node',
      "0 ok, 0 warnings, 1 failure",
    ]);
  });

  test("a node that cannot be reached fails with what could not be read", async () => {
    const lines: string[] = [];
    const code = await probeMainnetWcspr(["--node", "http://127.0.0.1:9/rpc"], {
      fetchImpl: replayFetch({ info_get_status: new Error("connect ECONNREFUSED 127.0.0.1:9") }),
      log: line => lines.push(line),
    });
    assert.equal(code, 1);
    assert.deepEqual(lines, [
      `Wrapped CSPR hash-${PACKAGE} on http://127.0.0.1:9/rpc (read-only)`,
      "fail  cannot read the node status (info_get_status: network (connect ECONNREFUSED 127.0.0.1:9)); check --node and run the probe again",
      "0 ok, 0 warnings, 1 failure",
    ]);
  });
});

describe("probe-mainnet-wcspr: the command line", () => {
  test("--help prints the usage and reads nothing", async () => {
    const { code, calls, lines } = await probe(["--", "--help"]);
    assert.equal(code, 0);
    assert.deepEqual(calls, []);
    assert.match(lines[0]!, /^usage: pnpm --filter @cascet\/e2e probe-mainnet-wcspr /);
    assert.match(lines[0]!, /It holds no key and never signs: it sends only info_get_status, query_global_state, state_get_dictionary_item\.$/);
  });

  test("bad arguments are refused before any request", async () => {
    const cases: Array<[string[], RegExp]> = [
      [["--send"], /^unknown argument "--send"; use --node, --holder, --events or --help$/],
      [["--node"], /^--node needs a value$/],
      [["--node", "--events", "4"], /^--node needs a value$/],
      [["--node", "ftp://node"], /^--node must be the http\(s\) URL of a Casper mainnet node's JSON-RPC, got "ftp:\/\/node"$/],
      [["--holder", "01abc"], /^--holder must be an account hash: 64 hex digits, optionally after "account-hash-" or "00"$/],
      [["--events", "0"], /^--events must be a whole number from 1 to 1000$/],
      [["--events", "1e3"], /^--events must be a whole number from 1 to 1000$/],
      [["--events=1001"], /^--events must be a whole number from 1 to 1000$/],
      [["--events", "4", "--events", "5"], /^--events is given twice; give it once$/],
    ];
    for (const [argv, message] of cases) {
      const calls: string[] = [];
      await assert.rejects(
        probeMainnetWcspr(argv, { fetchImpl: replayFetch({}, calls), log: () => {} }),
        (err: unknown) => err instanceof ProbeUsageError && message.test(err.message),
        argv.join(" "),
      );
      assert.deepEqual(calls, []);
    }
  });
});

describe("probe-mainnet-wcspr: decoding", () => {
  test("the recorded event schema: the three events the preemption check decodes, and the others", () => {
    const schemas = parseEventSchemas(mainnetWcsprNamedValues.__events_schema.bytes);
    assert.deepEqual([...schemas.keys()], [
      "AuthorizationCanceled",
      "AuthorizationUsed",
      "Burn",
      "DecreaseAllowance",
      "Deposit",
      "IncreaseAllowance",
      "Mint",
      "SetAllowance",
      "Transfer",
      "TransferFrom",
      "Withdrawal",
    ]);
    assert.equal(schemas.get("AuthorizationUsed"), "authorizer: Key, nonce: List<U8>");
    assert.equal(schemas.get("Transfer"), "sender: Key, recipient: Key, amount: U256");
    assert.equal(schemas.get("Deposit"), "account: Key, value: U256");
    assert.equal(schemas.get("TransferFrom"), "spender: Key, owner: Key, recipient: Key, amount: U256");
  });

  test("CLTypes nest; malformed schemas throw", () => {
    const nested = schemaBytes({ E: [["a", [17, 10, 13, 7]], ["b", [16, 0, 10]], ["c", [20, 3, 4, 5]], ["d", [15, 32, 0, 0, 0]], ["e", [14, 19, 10, 21]]] });
    assert.equal(parseEventSchemas(nested).get("E"), "a: Map<String, Option<U256>>, b: Result<Bool, String>, c: Tuple3<U8, U32, U64>, d: ByteArray<32>, e: List<Tuple2<String, Any>>");
    assert.throws(() => parseEventSchemas(`${mainnetWcsprNamedValues.__events_schema.bytes}00`), /trailing bytes/);
    assert.throws(() => parseEventSchemas(schemaBytes({ E: [["a", [99]]] })), /unknown CLType tag 99/);
    assert.throws(() => parseEventSchemas("0b00"), /truncated/);
    assert.throws(() => parseEventSchemas("zz"), /not hex/);
  });

  test("the accounts an event credits: Mint's recipient, Deposit's account, Transfer's sender and recipient", () => {
    assert.deepEqual(eventAccounts(mainnetWcsprEvents[0]!), { event: "Mint", accounts: [FIRST_HOLDER] });
    assert.deepEqual(eventAccounts(mainnetWcsprEvents[88]!), { event: "Deposit", accounts: [LATER_HOLDER] });
    // Contract (Key::Hash) parties are not accounts.
    assert.deepEqual(eventAccounts(mainnetWcsprEvents[623774]!), { event: "Transfer", accounts: [] });
    assert.deepEqual(eventAccounts(cesEvent("Transfer", accountKey(FIRST_HOLDER), accountKey(LATER_HOLDER), u256(5n))), { event: "Transfer", accounts: [FIRST_HOLDER, LATER_HOLDER] });
    assert.deepEqual(eventAccounts(mainnetWcsprEvents[623773]!), { event: "Withdrawal", accounts: [] });
    assert.equal(eventAccounts(mainnetWcsprEvents[0]!.slice(0, -2)), undefined);
    assert.equal(eventAccounts("zz"), undefined);
  });

  test("the balances item key and address of the recording are the node's own derivation", () => {
    // state_get_dictionary_item by URef and item key: the node hashed the seed and item key itself.
    assert.equal(balanceItemKey(LATER_HOLDER), "AGXMzOFbOfuQrsr4IoHh/Jqn9eJqVuMhHPspnqYr5Bx0");
    assert.equal(dictionaryAddress(BALANCES, balanceItemKey(LATER_HOLDER)), mainnetHolderByNode.dictionary_key);
    assert.equal(mainnetHolderByNode.stored_value.CLValue.parsed, mainnetWcsprBalances[LATER_HOLDER]!.parsed);
  });
});
