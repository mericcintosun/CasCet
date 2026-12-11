import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  cascetConfigSchema,
  DEFAULT_FACILITATOR_URL,
  isKnownCep3009Asset,
  NETWORK_CASPER_MAINNET,
  type CascetConfig,
  type CascetConfigInput,
} from "@cascet/core";
import {
  authorizationStyleOf,
  balanceItemKey,
  createCasperRpc,
  decodeCesEvent,
  dictionaryAddress,
  hostedPreflightAssets,
  isValueNotFound,
  latestContractHash,
  requirementExtra,
  TokenProbe,
  usedNonceItemKey,
  type CasperRpc,
  type EntryPointJson,
  type RpcFetch,
} from "@cascet/gateway";
import { formatAmount } from "./amounts.js";
import { NETWORKS } from "./facilitator-env.js";

/**
 * Read-only probe of the official Wrapped CSPR on Casper mainnet
 * (hash-8df5d267…), the token of the mainnet payment path: what the gateway,
 * its hosted-facilitator preflight and its preemption check read, read from a
 * mainnet node.
 *
 *  - the contract package: its versions, the latest enabled one, lock status;
 *  - the contract: `transfer_with_authorization`'s arguments (the
 *    authorization style), the entry points, the `balances` and `used_nonces`
 *    dictionaries, `name`, `symbol`, `decimals`, `chain_name`, and whether a
 *    `version` named key exists (the EIP-712 version is not stored on-chain on
 *    2026-12-11; the wasm comparison with testnet WCSPR v8 stands in for it);
 *  - the EIP-712 domain a gateway with a mainnet config builds, and that the
 *    config parses with the hosted facilitator and the preflight on;
 *  - the CES event schema the preemption check decodes;
 *  - the `balances` item key derivation, against an account the token's own
 *    events credit (or `--holder`), cross-checked with the node's derivation;
 *  - the reads of the gateway's TokenProbe (the hosted preflight);
 *  - the latest events: any AuthorizationUsed found checks the `used_nonces`
 *    derivation and the AuthorizationUsed → Transfer pair.
 *
 * It holds no key and never signs: its RPC client refuses every method but
 * info_get_status, query_global_state and state_get_dictionary_item.
 *
 *   pnpm --filter @cascet/e2e probe-mainnet-wcspr [--node <url>] [--holder <account hash>] [--events <n>]
 */

/** Official Wrapped CSPR on Casper mainnet, as read on-chain (read-only) on 2026-12-11. */
export const MAINNET_WCSPR = Object.freeze({
  packageHash: "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
  name: "Wrapped CSPR",
  symbol: "WCSPR",
  decimals: 9,
  /** The EIP-712 domain version: not stored on-chain, see {@link TESTNET_V8_WASM_SHA256}. */
  version: "1",
  network: NETWORK_CASPER_MAINNET,
  /** The latest enabled contract version on 2026-12-11 (versions 1 and 2 are disabled). */
  contractVersion: 3,
});

/**
 * sha256 of the wasm of testnet Wrapped CSPR's contract version 8
 * (contract-032706ae…), whose `transfer_with_authorization` accepted the
 * signatures over EIP-712 version "1" of the self-hosted testnet settles of
 * 2026-11-02. Mainnet version 3's wasm had the same sha256 on 2026-12-11.
 */
export const TESTNET_V8_WASM_SHA256 = "89461d73425d8c482d572cf774f569e27c39fd8bd3b341c2950a0f694c685dba";

/** The only RPC methods the probe sends. */
export const READ_ONLY_RPC_METHODS: readonly string[] = Object.freeze(["info_get_status", "query_global_state", "state_get_dictionary_item"]);

/** The EIP-712 domain type of Casper x402 tokens (@casper-ecosystem/casper-eip-712, as @x402/casper 2.29 uses it). */
export const EIP712_DOMAIN_TYPE = "EIP712Domain(string name,string version,string chain_name,bytes32 contract_package_hash)";

/** The schemas the preemption check's decoder (decodeCesEvent) expects. */
const DECODED_EVENT_SCHEMAS: Readonly<Record<string, string>> = Object.freeze({
  AuthorizationUsed: "authorizer: Key, nonce: List<U8>",
  AuthorizationCanceled: "authorizer: Key, nonce: List<U8>",
  Transfer: "sender: Key, recipient: Key, amount: U256",
});

const DEFAULT_EVENTS = 64;
const MAX_EVENTS = 1_000;
/** How many of the token's first events the holder search reads. */
const HOLDER_SCAN_EVENTS = 64;
const BATCH = 8;
const HEX64 = /^[0-9a-f]{64}$/;

const USAGE = `usage: pnpm --filter @cascet/e2e probe-mainnet-wcspr [--node <url>] [--holder <account hash>] [--events <n>]

Read-only probe of the official Wrapped CSPR on Casper mainnet (hash-${MAINNET_WCSPR.packageHash}).
  --node <url>        Casper mainnet node JSON-RPC (default ${NETWORKS["casper:casper"].rpcUrl})
  --holder <hash>     check the balances item key against this account (default: one the token's first events credit)
  --events <n>        how many of the latest events to scan for AuthorizationUsed (default ${DEFAULT_EVENTS}, at most ${MAX_EVENTS})
It holds no key and never signs: it sends only ${READ_ONLY_RPC_METHODS.join(", ")}.`;

/** A command-line mistake: printed with the usage. */
export class ProbeUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProbeUsageError";
  }
}

/** A read the probe cannot go on without failed. */
class ProbeStop extends Error {}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));
const short = (hex: string): string => `${hex.slice(0, 8)}…`;

/** A `fetch` for the RPC client that refuses every method but {@link READ_ONLY_RPC_METHODS}, before any request. */
export function readOnlyFetch(fetchImpl: RpcFetch): RpcFetch {
  return (url, init) => {
    let method: unknown;
    try {
      method = (JSON.parse(init.body) as { method?: unknown }).method;
    } catch {
      method = undefined;
    }
    if (typeof method !== "string" || !READ_ONLY_RPC_METHODS.includes(method)) {
      return Promise.reject(new Error(`the probe only reads: it refuses the RPC method ${JSON.stringify(method)}`));
    }
    return fetchImpl(url, init);
  };
}

/**
 * The gateway config the probe checks: mainnet Wrapped CSPR settled by the
 * hosted facilitator, with `settlement.nodeUrl` so the gateway preflights it.
 * The payee is a placeholder and the upstream is never started.
 */
export function mainnetWcsprConfigInput(nodeUrl: string): CascetConfigInput {
  return {
    name: "mainnet-wcspr-probe",
    upstream: { type: "http", url: "http://127.0.0.1:9/mcp" },
    network: MAINNET_WCSPR.network,
    payTo: `00${"ab".repeat(32)}`,
    asset: {
      packageHash: `hash-${MAINNET_WCSPR.packageHash}`,
      name: MAINNET_WCSPR.name,
      symbol: MAINNET_WCSPR.symbol,
      decimals: MAINNET_WCSPR.decimals,
      version: MAINNET_WCSPR.version,
      authorization: "cep3009-value",
      // The probe prices no tool, so this rate is never used. A casper:casper
      // asset must set one all the same (from 0.1.2 the gateway refuses it
      // without), and 673 WCSPR per USD is the CSPR price of 2026-12-11.
      tokensPerUsd: 673,
    },
    facilitator: { url: DEFAULT_FACILITATOR_URL, authScheme: "raw" },
    settlement: { nodeUrl },
    pricing: {},
  };
}

/**
 * The EIP-712 domain buyers sign over for the config's first asset: the 402's
 * `extra.name` and `extra.version` (requirementExtra), the network as
 * `chain_name`, the package hash as `contract_package_hash`, as @x402/casper's
 * buildTransferWithAuthorizationDigest builds it.
 */
export function eip712DomainOf(cfg: CascetConfig): { name: string; version: string; chain_name: string; contract_package_hash: string } {
  const extra = requirementExtra(cfg.asset);
  return { name: extra["name"]!, version: extra["version"]!, chain_name: cfg.network, contract_package_hash: `0x${cfg.asset.packageHash}` };
}

class ByteReader {
  private offset = 0;
  constructor(private readonly bytes: Uint8Array) {}

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  take(n: number): Uint8Array {
    if (n < 0 || this.offset + n > this.bytes.length) throw new RangeError("truncated");
    const out = this.bytes.subarray(this.offset, this.offset + n);
    this.offset += n;
    return out;
  }

  u8(): number {
    return this.take(1)[0]!;
  }

  u32(): number {
    return Buffer.from(this.take(4)).readUInt32LE(0);
  }

  string(): string {
    return new TextDecoder("utf-8", { fatal: true }).decode(this.take(this.u32()));
  }

  /** A Key::Account (tag 0) or Key::Hash (tag 1). */
  key(): { tag: number; hash: string } {
    const tag = this.u8();
    if (tag !== 0 && tag !== 1) throw new RangeError(`unsupported key tag ${tag}`);
    return { tag, hash: Buffer.from(this.take(32)).toString("hex") };
  }
}

const SIMPLE_CL_TYPES: Readonly<Record<number, string>> = Object.freeze({
  0: "Bool",
  1: "I32",
  2: "I64",
  3: "U8",
  4: "U32",
  5: "U64",
  6: "U128",
  7: "U256",
  8: "U512",
  9: "Unit",
  10: "String",
  11: "Key",
  12: "URef",
  21: "Any",
  22: "PublicKey",
});

/** One CLType from its bytes (casper-types' serialization), as text: "Key", "List<U8>", "Map<String, U256>". */
function readClType(r: ByteReader, depth = 0): string {
  if (depth > 16) throw new RangeError("CLType nested too deep");
  const tag = r.u8();
  const simple = SIMPLE_CL_TYPES[tag];
  if (simple) return simple;
  const inner = () => readClType(r, depth + 1);
  switch (tag) {
    case 13:
      return `Option<${inner()}>`;
    case 14:
      return `List<${inner()}>`;
    case 15:
      return `ByteArray<${r.u32()}>`;
    case 16: {
      const ok = inner();
      return `Result<${ok}, ${inner()}>`;
    }
    case 17: {
      const key = inner();
      return `Map<${key}, ${inner()}>`;
    }
    case 18:
    case 19:
    case 20: {
      const items: string[] = [];
      for (let i = 0; i < tag - 17; i++) items.push(inner());
      return `Tuple${tag - 17}<${items.join(", ")}>`;
    }
    default:
      throw new RangeError(`unknown CLType tag ${tag}`);
  }
}

/**
 * The CES `__events_schema` value (Map<String, List<Tuple2<String, CLType>>>)
 * as event name → "field: Type, …". Throws on malformed bytes.
 */
export function parseEventSchemas(bytesHex: string): Map<string, string> {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(bytesHex)) throw new RangeError("not hex");
  const r = new ByteReader(Buffer.from(bytesHex, "hex"));
  const schemas = new Map<string, string>();
  const count = r.u32();
  for (let i = 0; i < count; i++) {
    const name = r.string();
    const fields: string[] = [];
    const fieldCount = r.u32();
    for (let j = 0; j < fieldCount; j++) {
      const field = r.string();
      fields.push(`${field}: ${readClType(r)}`);
    }
    schemas.set(name, fields.join(", "));
  }
  if (r.remaining !== 0) throw new RangeError("trailing bytes after the schemas");
  return schemas;
}

/**
 * The accounts (Key::Account) a CES event of the token credits or debits:
 * Mint's recipient, Deposit's account, Transfer's sender and recipient. Empty
 * for other events, undefined for malformed bytes.
 */
export function eventAccounts(bytesHex: string): { event: string; accounts: string[] } | undefined {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(bytesHex)) return undefined;
  try {
    const outer = new ByteReader(Buffer.from(bytesHex, "hex"));
    const length = outer.u32();
    if (length !== outer.remaining) return undefined;
    const r = new ByteReader(outer.take(length));
    const event = r.string().replace(/^event_/, "");
    const keys = event === "Mint" || event === "Deposit" ? [r.key()] : event === "Transfer" ? [r.key(), r.key()] : [];
    return { event, accounts: keys.filter(key => key.tag === 0).map(key => key.hash) };
  } catch {
    return undefined;
  }
}

/** A CLType as nodes print it in JSON ("U256", {"List":"U8"}, {"Map":{"key":…,"value":…}}), as text: "List<U8>". */
function clTypeText(type: unknown): string {
  if (typeof type === "string") return type;
  if (typeof type !== "object" || type === null || Array.isArray(type)) return JSON.stringify(type);
  const [kind, inner] = Object.entries(type)[0] ?? ["?", undefined];
  if (Array.isArray(inner)) return `${kind}<${inner.map(clTypeText).join(", ")}>`;
  if (kind === "Map" && typeof inner === "object" && inner !== null) {
    const { key, value } = inner as { key?: unknown; value?: unknown };
    return `Map<${clTypeText(key)}, ${clTypeText(value)}>`;
  }
  return `${kind}<${typeof inner === "number" ? inner : clTypeText(inner)}>`;
}

/** An entry point's access as a suffix: "" when public, " (constructor_group only)" for a group. */
function accessText(access: unknown): string {
  if (access === "Public") return "";
  const groups = typeof access === "object" && access !== null ? (access as { Groups?: unknown }).Groups : undefined;
  return Array.isArray(groups) ? ` (${groups.map(String).join(", ")} only)` : ` (${JSON.stringify(access)})`;
}

function normalizeAccountHash(value: string): string | undefined {
  const bare = value.trim().toLowerCase().replace(/^account-hash-/, "").replace(/^00(?=[0-9a-f]{64}$)/, "");
  return HEX64.test(bare) ? bare : undefined;
}

interface ProbeArgs {
  node: string;
  holder?: string;
  events: number;
  help: boolean;
}

/** `--node`, `--holder`, `--events` (as `--name value` or `--name=value`) and `--help`; a leading `--` (pnpm's) is dropped. */
function parseArgs(argvIn: readonly string[]): ProbeArgs {
  const argv = argvIn[0] === "--" ? argvIn.slice(1) : [...argvIn];
  const values = new Map<string, string>();
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--help") {
      help = true;
      continue;
    }
    const match = /^--(node|holder|events)(?:=(.*))?$/s.exec(arg);
    if (!match) throw new ProbeUsageError(`unknown argument ${JSON.stringify(arg)}; use --node, --holder, --events or --help`);
    const name = match[1]!;
    if (values.has(name)) throw new ProbeUsageError(`--${name} is given twice; give it once`);
    const value = match[2] ?? argv[++i];
    if (value === undefined || value === "" || (match[2] === undefined && value.startsWith("--"))) {
      throw new ProbeUsageError(`--${name} needs a value`);
    }
    values.set(name, value);
  }
  const node = values.get("node") ?? NETWORKS["casper:casper"].rpcUrl;
  let url: URL | undefined;
  try {
    url = new URL(node);
  } catch {
    url = undefined;
  }
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new ProbeUsageError(`--node must be the http(s) URL of a Casper mainnet node's JSON-RPC, got ${JSON.stringify(node)}`);
  }
  const holderArg = values.get("holder");
  const holder = holderArg === undefined ? undefined : normalizeAccountHash(holderArg);
  if (holderArg !== undefined && holder === undefined) {
    throw new ProbeUsageError(`--holder must be an account hash: 64 hex digits, optionally after "account-hash-" or "00"`);
  }
  const eventsArg = values.get("events");
  const events = eventsArg === undefined ? DEFAULT_EVENTS : Number(eventsArg);
  if (!Number.isInteger(events) || events < 1 || events > MAX_EVENTS || (eventsArg !== undefined && !/^\d+$/.test(eventsArg))) {
    throw new ProbeUsageError(`--events must be a whole number from 1 to ${MAX_EVENTS}`);
  }
  return { node, events, help, ...(holder ? { holder } : {}) };
}

type Status = "ok" | "warn" | "fail" | "info";
type Line = (status: Status, text: string) => void;

export interface ProbeDeps {
  /** The RPC transport (default: global fetch); the probe wraps it in {@link readOnlyFetch}. */
  fetchImpl?: RpcFetch;
  log?: (line: string) => void;
  /** Timeout of one RPC call (the wasm read is one 668 KB answer). Default 30 s. */
  timeoutMs?: number;
  /** The wasm sha256 that confirms EIP-712 version "1". Default {@link TESTNET_V8_WASM_SHA256}. */
  referenceWasmSha256?: string;
  /** The nonce of the unused-nonce read (64 hex). Default: random. */
  randomNonce?: () => string;
}

/**
 * Run the probe for `argv`; resolves to the exit code: 0 when every check
 * passed (warnings allowed), 1 when one failed or a read was impossible.
 */
export async function probeMainnetWcspr(argv: readonly string[], deps: ProbeDeps = {}): Promise<number> {
  const log = deps.log ?? ((text: string) => console.log(text));
  const args = parseArgs(argv);
  if (args.help) {
    log(USAGE);
    return 0;
  }
  const counts: Record<Status, number> = { ok: 0, warn: 0, fail: 0, info: 0 };
  const line: Line = (status, text) => {
    counts[status]++;
    log(`${status.padEnd(4)}  ${text}`);
  };
  const baseFetch: RpcFetch = deps.fetchImpl ?? ((url, init) => fetch(url, init));
  const rpc = createCasperRpc(args.node, { fetchImpl: readOnlyFetch(baseFetch), timeoutMs: deps.timeoutMs ?? 30_000 });

  log(`Wrapped CSPR hash-${MAINNET_WCSPR.packageHash} on ${args.node} (read-only)`);
  try {
    const { state, height } = await openState(rpc, line);
    const contractHash = await checkPackage(state, line);
    const contract = await checkContract(state, contractHash, line);
    const token = await checkNamedValues(state, contract, line);
    const versionConfirmed = await checkVersion(state, contract, deps.referenceWasmSha256 ?? TESTNET_V8_WASM_SHA256, line);
    checkGatewayConfig(args.node, token, versionConfirmed, line);
    checkEventSchema(token.schemaBytes, line);
    const holder = await checkHolder(state, contract, token.eventsLength, args.holder, line);
    const nonce = deps.randomNonce?.() ?? randomBytes(32).toString("hex");
    await checkTokenProbe(rpc, holder, holder?.account ?? args.holder ?? "0".repeat(64), nonce, height, line);
    await checkLatestEvents(state, contract, token.eventsLength, args.events, line);
  } catch (err) {
    if (!(err instanceof ProbeStop)) throw err;
    line("fail", err.message);
  }
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  log(`${counts.ok} ok, ${plural(counts.warn, "warning")}, ${plural(counts.fail, "failure")}`);
  return counts.fail > 0 ? 1 : 0;
}

interface StoredValue {
  [kind: string]: unknown;
}

interface ClValueJson {
  cl_type?: unknown;
  bytes?: unknown;
  parsed?: unknown;
}

const textOf = (value: ClValueJson | undefined): string | undefined => (typeof value?.parsed === "string" ? value.parsed : undefined);
const u256Of = (value: ClValueJson | undefined): bigint | undefined =>
  typeof value?.parsed === "string" && /^\d+$/.test(value.parsed) ? BigInt(value.parsed) : undefined;
const inWcspr = (raw: bigint): string => `${raw} (${formatAmount(raw, MAINNET_WCSPR.decimals)} WCSPR)`;

/** Run a read; a failure stops the probe, naming what could not be read. */
async function attempt<T>(what: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (err) {
    throw new ProbeStop(`cannot read ${what} (${errorText(err)}); check --node and run the probe again`);
  }
}

/** The node's answer, or undefined when it says the value does not exist. */
async function unlessNotFound<T>(call: () => Promise<T>): Promise<T | undefined> {
  try {
    return await call();
  } catch (err) {
    if (isValueNotFound(err)) return undefined;
    throw err;
  }
}

/** Reads at one state root of the node: every read of the probe but the TokenProbe's, which reads the latest state as the gateway does. */
class StateReader {
  constructor(
    private readonly rpc: CasperRpc,
    readonly root: string,
  ) {}

  /** A global-state value (query_global_state); undefined when the node says it does not exist. */
  value(what: string, key: string, path: string[] = []): Promise<StoredValue | undefined> {
    return attempt(what, () =>
      unlessNotFound(async () => {
        const result = await this.rpc.call<{ stored_value?: unknown }>("query_global_state", { state_identifier: { StateRootHash: this.root }, key, path });
        if (typeof result?.stored_value !== "object" || result.stored_value === null) throw new Error("the answer carries no stored value");
        return result.stored_value as StoredValue;
      }),
    );
  }

  async clValue(what: string, key: string, path: string[] = []): Promise<ClValueJson | undefined> {
    const value = (await this.value(what, key, path))?.["CLValue"];
    return typeof value === "object" && value !== null ? (value as ClValueJson) : undefined;
  }

  /** CES events by index, {@link BATCH} at a time, read as the gateway's preemption check reads them; undefined when absent. */
  async events(contractKey: string, indexes: readonly number[]): Promise<Map<number, string | undefined>> {
    const read = (index: number) =>
      attempt(`event #${index}`, () =>
        unlessNotFound(async () => {
          const item = await this.rpc.call<{ stored_value?: { CLValue?: ClValueJson } }>("state_get_dictionary_item", {
            state_root_hash: this.root,
            dictionary_identifier: { ContractNamedKey: { key: contractKey, dictionary_name: "__events", dictionary_item_key: String(index) } },
          });
          const bytes = item?.stored_value?.CLValue?.bytes;
          if (typeof bytes !== "string") throw new Error("the answer carries no CLValue bytes");
          return bytes;
        }),
      );
    const out = new Map<number, string | undefined>();
    for (let i = 0; i < indexes.length; i += BATCH) {
      const batch = indexes.slice(i, i + BATCH);
      const bytes = await Promise.all(batch.map(read));
      batch.forEach((index, j) => out.set(index, bytes[j]));
    }
    return out;
  }

  /** The node's own derivation of a dictionary item from its seed URef and item key; undefined when there is no such item. */
  nodeItem(what: string, seedURef: string, itemKey: string): Promise<{ address: string; parsed: unknown } | undefined> {
    return attempt(what, () =>
      unlessNotFound(async () => {
        const item = await this.rpc.call<{ dictionary_key?: unknown; stored_value?: { CLValue?: ClValueJson } }>("state_get_dictionary_item", {
          state_root_hash: this.root,
          dictionary_identifier: { URef: { seed_uref: seedURef, dictionary_item_key: itemKey } },
        });
        return { address: String(item?.dictionary_key), parsed: item?.stored_value?.CLValue?.parsed };
      }),
    );
  }
}

/** The node must serve mainnet; its last block's state root is the one every read below uses. */
async function openState(rpc: CasperRpc, line: Line): Promise<{ state: StateReader; height: unknown }> {
  const status = await attempt("the node status", () =>
    rpc.call<{
      chainspec_name?: unknown;
      build_version?: unknown;
      last_added_block_info?: { state_root_hash?: unknown; height?: unknown; timestamp?: unknown };
    }>("info_get_status", []),
  );
  if (status?.chainspec_name !== "casper") {
    throw new ProbeStop(`--node serves the chain ${JSON.stringify(status?.chainspec_name)}, not Casper mainnet ("casper"); give --node a mainnet node`);
  }
  const block = status.last_added_block_info;
  const root = block?.state_root_hash;
  if (typeof root !== "string" || !HEX64.test(root)) throw new ProbeStop("the node status has no state root hash; give --node a synced mainnet node");
  line("info", `node: chain casper, build ${String(status.build_version)}, block ${String(block?.height)} (${String(block?.timestamp)}), state root ${root}`);
  return { state: new StateReader(rpc, root), height: block?.height };
}

interface PackageJson {
  versions?: Array<{ contract_hash?: unknown; contract_version?: unknown; protocol_version_major?: unknown }>;
  disabled_versions?: unknown[];
  lock_status?: unknown;
  groups?: Array<{ group_name?: unknown; group_users?: unknown }>;
  access_key?: unknown;
}

/** The package's versions and lock status; resolves to its latest enabled contract (the gateway's choice). */
async function checkPackage(state: StateReader, line: Line): Promise<string> {
  const pkg = (await state.value("the token package", `hash-${MAINNET_WCSPR.packageHash}`))?.["ContractPackage"];
  if (typeof pkg !== "object" || pkg === null) {
    throw new ProbeStop(`hash-${MAINNET_WCSPR.packageHash} is not a contract package on this node; give --node a mainnet node`);
  }
  const { versions = [], disabled_versions: disabled = [], lock_status: lock, groups = [], access_key: accessKey } = pkg as PackageJson;
  const listed = versions.map(v => `${String(v.contract_version)} ${String(v.contract_hash)} (protocol ${String(v.protocol_version_major)})`);
  line("info", `package versions: ${listed.join(", ")}; disabled ${JSON.stringify(disabled)}`);
  const groupText = groups.map(g => `${String(g.group_name)} (${Array.isArray(g.group_users) ? g.group_users.length : 0} users)`).join(", ");
  const upgradable = lock === "Unlocked" ? " (the holder of its access key can add a contract version)" : "";
  line("info", `package lock status ${String(lock)}${upgradable}; groups ${groupText || "none"}; access key ${String(accessKey)}`);

  let contractHash: string;
  try {
    contractHash = latestContractHash(pkg as Parameters<typeof latestContractHash>[0]);
  } catch (err) {
    throw new ProbeStop(`the token package has no enabled contract version (${errorText(err)})`);
  }
  const version = Number(versions.find(v => String(v.contract_hash).replace(/^contract-/, "") === contractHash)?.contract_version);
  if (version === MAINNET_WCSPR.contractVersion) {
    line("ok", `latest enabled contract: version ${version}, contract-${contractHash}, as recorded on 2026-12-11`);
  } else {
    line(
      "warn",
      `the latest enabled contract is version ${version} (contract-${contractHash}), not version ${MAINNET_WCSPR.contractVersion} as recorded on 2026-12-11: check every result below, then update MAINNET_WCSPR`,
    );
  }
  return contractHash;
}

interface ContractJson {
  named_keys?: Array<{ name?: unknown; key?: unknown }>;
  entry_points?: Array<EntryPointJson & { access?: unknown }>;
  contract_wasm_hash?: unknown;
  protocol_version?: unknown;
}

interface ContractFacts {
  contractKey: string;
  namedKeys: Map<string, string>;
  balancesURef: string;
  usedNoncesURef: string;
  wasmHash: string;
}

/** `transfer_with_authorization`'s arguments (the authorization style), the entry points, the named keys and dictionaries. */
async function checkContract(state: StateReader, contractHash: string, line: Line): Promise<ContractFacts> {
  const contractKey = `hash-${contractHash}`;
  const contract = (await state.value("the token contract", contractKey))?.["Contract"];
  if (typeof contract !== "object" || contract === null) throw new ProbeStop(`contract-${contractHash} is not a contract on this node`);
  const { named_keys: keys = [], entry_points: entryPoints = [], contract_wasm_hash: wasm, protocol_version: protocol } = contract as ContractJson;

  const twa = entryPoints.find(ep => ep.name === "transfer_with_authorization");
  const signature = twa
    ? `transfer_with_authorization(${(twa.args ?? []).map(arg => `${String(arg.name)}: ${clTypeText(arg.cl_type)}`).join(", ")})`
    : "no transfer_with_authorization";
  const style = authorizationStyleOf(entryPoints);
  if (style === "cep3009-value") line("ok", `${signature}: cep3009-value, the style the hosted facilitator settles`);
  else line("fail", `${signature}: ${style ?? "neither style"}, not cep3009-value; the hosted facilitator cannot settle this token`);
  line("info", `entry points (${entryPoints.length}): ${entryPoints.map(ep => `${String(ep.name)}${accessText(ep.access)}`).join(", ")}`);
  line("info", `contract protocol ${String(protocol)}, wasm ${String(wasm)}`);

  const namedKeys = new Map<string, string>();
  for (const nk of keys) if (typeof nk.name === "string" && typeof nk.key === "string") namedKeys.set(nk.name, nk.key);
  line("info", `named keys: ${[...namedKeys.keys()].join(", ")}`);
  const balancesURef = namedKeys.get("balances");
  const usedNoncesURef = namedKeys.get("used_nonces");
  if (!balancesURef || !usedNoncesURef) {
    throw new ProbeStop(`the contract has no ${balancesURef ? "used_nonces" : "balances"} dictionary; the gateway cannot preflight this token`);
  }
  line("ok", `dictionaries: balances ${balancesURef}, used_nonces ${usedNoncesURef}`);
  const wasmHash = String(wasm ?? "").replace(/^contract-wasm-/, "");
  if (!HEX64.test(wasmHash)) throw new ProbeStop(`the contract names no wasm hash (${JSON.stringify(wasm)})`);
  return { contractKey, namedKeys, balancesURef, usedNoncesURef, wasmHash };
}

interface TokenFacts {
  name?: string;
  chainName?: string;
  eventsLength?: number;
  schemaBytes?: string;
}

/** `name`, `chain_name` (the EIP-712 domain), `decimals`, `symbol`, `total_supply` and the CES keys. */
async function checkNamedValues(state: StateReader, contract: ContractFacts, line: Line): Promise<TokenFacts> {
  const names = ["name", "symbol", "decimals", "chain_name", "total_supply", "__events_ces_version", "__events_length", "__events_schema"] as const;
  const values = await Promise.all(
    names.map(name => (contract.namedKeys.has(name) ? state.clValue(`the named key ${name}`, contract.contractKey, [name]) : Promise.resolve(undefined))),
  );
  const [name, symbol, decimals, chainName, totalSupply, cesVersion, eventsLength, schema] = values;
  const facts: TokenFacts = {};
  const onChainName = textOf(name);
  const onChainChain = textOf(chainName);
  if (onChainName !== undefined) facts.name = onChainName;
  if (onChainChain !== undefined) facts.chainName = onChainChain;
  if (onChainName === MAINNET_WCSPR.name) line("ok", `name ${JSON.stringify(onChainName)} (the EIP-712 domain name)`);
  else line("fail", `name is ${JSON.stringify(onChainName)}, not ${JSON.stringify(MAINNET_WCSPR.name)}: the gateway's asset.name must equal it`);
  if (onChainChain === MAINNET_WCSPR.network) line("ok", `chain_name ${JSON.stringify(onChainChain)} (the EIP-712 domain chain_name)`);
  else line("fail", `chain_name is ${JSON.stringify(onChainChain)}, not ${JSON.stringify(MAINNET_WCSPR.network)}: buyers sign over the network as chain_name`);
  if (decimals?.parsed === MAINNET_WCSPR.decimals) line("ok", `decimals ${MAINNET_WCSPR.decimals}`);
  else line("fail", `decimals is ${JSON.stringify(decimals?.parsed)}, not ${MAINNET_WCSPR.decimals}: every price in WCSPR would be off`);
  if (textOf(symbol) === MAINNET_WCSPR.symbol) line("ok", `symbol ${JSON.stringify(MAINNET_WCSPR.symbol)}`);
  else line("warn", `symbol is ${JSON.stringify(textOf(symbol))}, not ${JSON.stringify(MAINNET_WCSPR.symbol)} (display only)`);

  const supply = u256Of(totalSupply);
  const length = typeof eventsLength?.parsed === "number" && Number.isInteger(eventsLength.parsed) ? eventsLength.parsed : undefined;
  if (length !== undefined) facts.eventsLength = length;
  if (typeof schema?.bytes === "string") facts.schemaBytes = schema.bytes;
  line(
    "info",
    `total_supply ${supply === undefined ? "unreadable" : inWcspr(supply)}, CES version ${JSON.stringify(cesVersion?.parsed)}, ${length ?? "unreadable"} events`,
  );
  return facts;
}

/**
 * The EIP-712 domain version: a `version` named key if there is one;
 * otherwise the wasm must be the one version "1" was checked on (testnet
 * WCSPR v8). Resolves to whether version "1" is confirmed.
 */
async function checkVersion(state: StateReader, contract: ContractFacts, referenceSha: string, line: Line): Promise<boolean> {
  let confirmed: boolean | undefined;
  if (contract.namedKeys.has("version")) {
    const version = textOf(await state.clValue("the named key version", contract.contractKey, ["version"]));
    confirmed = version === MAINNET_WCSPR.version;
    line(confirmed ? "ok" : "fail", `version ${JSON.stringify(version)}${confirmed ? "" : `, not ${JSON.stringify(MAINNET_WCSPR.version)}: the gateway's asset.version must equal it`}`);
  } else {
    line("info", "no `version` named key: the EIP-712 domain version is not stored on-chain");
  }
  const wasm = (await state.value("the contract wasm", `hash-${contract.wasmHash}`))?.["ContractWasm"];
  const hex = typeof wasm === "string" ? wasm : typeof wasm === "object" && wasm !== null ? (wasm as { bytes?: unknown }).bytes : undefined;
  if (typeof hex !== "string" || !/^(?:[0-9a-fA-F]{2})+$/.test(hex)) throw new ProbeStop(`contract-wasm-${contract.wasmHash} has no readable bytes`);
  const bytes = Buffer.from(hex, "hex");
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha === referenceSha) {
    line("ok", `wasm sha256 ${sha} (${bytes.length} bytes) is testnet WCSPR v8's, which accepted signatures over EIP-712 version "1" (testnet settles of 2026-11-02)`);
    return confirmed ?? true;
  }
  line("warn", `wasm sha256 ${sha} (${bytes.length} bytes) differs from testnet WCSPR v8's (${short(referenceSha)}): version "1" is unconfirmed for this contract`);
  return confirmed ?? false;
}

/** A mainnet config with this asset and the hosted facilitator: it parses, the gateway preflights it, and the EIP-712 domain of its 402. */
function checkGatewayConfig(nodeUrl: string, token: TokenFacts, versionConfirmed: boolean, line: Line): void {
  const parsed = cascetConfigSchema.safeParse(mainnetWcsprConfigInput(nodeUrl));
  if (!parsed.success) throw new ProbeStop(`the mainnet config does not parse: ${parsed.error.issues.map(issue => issue.message).join("; ")}`);
  const cfg = parsed.data;
  const preflighted = hostedPreflightAssets(cfg).map(asset => asset.id);
  if (preflighted.includes(cfg.asset.id) && isKnownCep3009Asset(cfg.network, cfg.asset.packageHash) && cfg.asset.authorization === "cep3009-value") {
    line("ok", `a ${cfg.network} config with this asset and the hosted facilitator parses, and the gateway preflights it (settlement.nodeUrl)`);
  } else {
    line("fail", `the mainnet config parses, but the gateway would not preflight ${cfg.asset.id} (preflighted: ${preflighted.join(", ") || "none"})`);
  }
  line("info", `402 extra: ${JSON.stringify(requirementExtra(cfg.asset))}`);
  const domain = eip712DomainOf(cfg);
  const matches = domain.name === token.name && domain.chain_name === token.chainName;
  const status: Status = !matches ? "fail" : versionConfirmed ? "ok" : "warn";
  const note = !matches ? " (its name or chain_name differs from the chain's)" : versionConfirmed ? "" : ` (version ${JSON.stringify(domain.version)} unconfirmed)`;
  line(status, `EIP-712 domain buyers sign over: ${JSON.stringify(domain)}${note}`);
  line("info", EIP712_DOMAIN_TYPE);
}

/** The CES event schema: AuthorizationUsed, AuthorizationCanceled and Transfer must be what the preemption check decodes. */
function checkEventSchema(schemaBytes: string | undefined, line: Line): void {
  let schemas: Map<string, string> | undefined;
  try {
    schemas = schemaBytes === undefined ? undefined : parseEventSchemas(schemaBytes);
  } catch {
    schemas = undefined;
  }
  if (!schemas) {
    line("fail", "the __events_schema named key is missing or unreadable; the preemption check cannot rely on the token's events");
    return;
  }
  const decoded = Object.entries(DECODED_EVENT_SCHEMAS);
  const wrong = decoded.filter(([event, fields]) => schemas.get(event) !== fields);
  for (const [event, fields] of wrong) {
    line("fail", `event ${event} is ${schemas.has(event) ? `(${schemas.get(event)})` : "missing"}, not (${fields}): the preemption check cannot decode it`);
  }
  if (wrong.length === 0) line("ok", `event schema: ${decoded.map(([event, fields]) => `${event}(${fields})`).join(", ")}, as the preemption check decodes them`);
  const others = [...schemas].filter(([event]) => !Object.hasOwn(DECODED_EVENT_SCHEMAS, event));
  line("info", `other events: ${others.map(([event, fields]) => `${event}(${fields})`).join(", ") || "none"}`);
}

interface Holder {
  account: string;
  /** Where the account came from: "--holder" or "event #N <Event>". */
  source: string;
  itemKey: string;
  address: string;
  raw: bigint;
}

/**
 * The `balances` item key derivation: the derived address of `--holder`, or
 * of an account the token's first events credit, must hold an entry, and the
 * node must derive the same address from the seed URef and item key.
 */
async function checkHolder(state: StateReader, contract: ContractFacts, eventsLength: number | undefined, holderArg: string | undefined, line: Line): Promise<Holder | undefined> {
  const balanceOf = async (account: string) => {
    const itemKey = balanceItemKey(account);
    const address = dictionaryAddress(contract.balancesURef, itemKey);
    const raw = u256Of(await state.clValue(`the balance of account-hash-${account}`, address));
    return { account, itemKey, address, raw };
  };
  let holder: Holder | undefined;
  if (holderArg !== undefined) {
    const balance = await balanceOf(holderArg);
    if (balance.raw !== undefined) holder = { ...balance, raw: balance.raw, source: "--holder" };
    else line("warn", `account-hash-${holderArg} has no balances entry at ${balance.address} (no WCSPR, or a wrong derivation); pass a --holder that holds WCSPR`);
  } else {
    const tried = new Set<string>();
    const scan = Math.min(HOLDER_SCAN_EVENTS, eventsLength ?? 0);
    for (let start = 0; !holder && start < scan; start += BATCH) {
      const indexes = Array.from({ length: Math.min(BATCH, scan - start) }, (_, i) => start + i);
      const events = await state.events(contract.contractKey, indexes);
      for (const [index, bytes] of events) {
        const decoded = bytes === undefined ? undefined : eventAccounts(bytes);
        for (const account of decoded?.accounts ?? []) {
          if (holder || tried.has(account)) continue;
          tried.add(account);
          const balance = await balanceOf(account);
          if (balance.raw !== undefined) holder = { ...balance, raw: balance.raw, source: `event #${index} ${decoded!.event}` };
        }
        if (holder) break;
      }
    }
    if (!holder && tried.size > 0) {
      line(
        "fail",
        `no account the token's first events credit (${tried.size} tried) has a balances entry at the derived address: the balances item key derivation does not match`,
      );
    } else if (!holder) {
      line("warn", `no account in the token's first ${scan} events; pass --holder <account hash> to check the balances item key`);
    }
  }
  if (!holder) return undefined;
  line("ok", `balances entry of account-hash-${holder.account} (${holder.source}): item key ${holder.itemKey}, ${holder.address}, ${inWcspr(holder.raw)}`);
  const byNode = await state.nodeItem(`the node's derivation of the balances entry of account-hash-${short(holder.account)}`, contract.balancesURef, holder.itemKey);
  if (byNode?.address === holder.address && byNode.parsed === String(holder.raw)) {
    line("ok", "the node derives the same address from the balances URef and the item key, with the same balance");
  } else {
    line("fail", `the node derives ${byNode ? `${byNode.address} (${JSON.stringify(byNode.parsed)})` : "no entry"} from the balances URef and the item key, not ${holder.address}`);
  }
  return holder;
}

/** The gateway's TokenProbe, the hosted preflight's reads (at the latest block, as the gateway reads). */
async function checkTokenProbe(rpc: CasperRpc, holder: Holder | undefined, account: string, nonce: string, height: unknown, line: Line): Promise<void> {
  const probe = new TokenProbe(rpc);
  const asset = MAINNET_WCSPR.packageHash;
  const [style, name, chainName, balance, used] = await attempt("the token through the gateway's TokenProbe", () =>
    Promise.all([
      probe.authorizationStyle(asset),
      probe.tokenName(asset),
      probe.chainName(asset),
      holder ? probe.balanceOf(asset, holder.account) : Promise.resolve(undefined),
      probe.isNonceUsed(asset, account, nonce),
    ]),
  );
  const ok = style === "cep3009-value" && name === MAINNET_WCSPR.name && chainName === MAINNET_WCSPR.network && !used;
  line(
    ok ? "ok" : "fail",
    `TokenProbe (the hosted preflight's reads): style ${style}, name ${JSON.stringify(name)}, chain_name ${JSON.stringify(chainName)}, a random nonce of account-hash-${short(account)} ${used ? "USED" : "unused"}`,
  );
  if (holder && balance !== undefined) {
    if (balance === holder.raw) line("ok", `TokenProbe reads the same balance of account-hash-${short(holder.account)}: ${balance}`);
    else line("warn", `TokenProbe reads ${balance} for account-hash-${short(holder.account)} at the latest block, ${holder.raw} at block ${String(height)}: run the probe again if it moved`);
  }
}

/**
 * The latest events, as the gateway's preemption check reads them. Each
 * AuthorizationUsed must be followed by its Transfer, and its used_nonces
 * entry must sit at the derived address (the node derives the same).
 */
async function checkLatestEvents(state: StateReader, contract: ContractFacts, eventsLength: number | undefined, count: number, line: Line): Promise<void> {
  if (eventsLength === undefined || eventsLength <= 0) {
    line("warn", "the token has no readable __events_length; the latest events are not checked");
    return;
  }
  const lowest = Math.max(0, eventsLength - count);
  const indexes = Array.from({ length: eventsLength - lowest }, (_, i) => eventsLength - 1 - i);
  const events = await state.events(contract.contractKey, indexes);
  const decode = (bytes: string | undefined) => (bytes === undefined ? undefined : decodeCesEvent(bytes));
  const kinds = new Map<string, number>();
  const used: number[] = [];
  for (const [index, bytes] of events) {
    const event = decode(bytes);
    const kind = event === undefined ? "unreadable" : event.name === "Other" ? event.rawName.replace(/^event_/, "") : event.name;
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    if (event?.name === "AuthorizationUsed") used.push(index);
  }
  line("info", `events #${lowest}-#${eventsLength - 1}: ${[...kinds].map(([kind, n]) => `${kind} ${n}`).join(", ")}`);
  if (used.length === 0) {
    line("info", "no AuthorizationUsed among them: the used_nonces item key is checked on testnet WCSPR v8 only (same wasm); --events scans more");
    return;
  }
  for (const index of used.sort((a, b) => a - b)) {
    const event = decode(events.get(index));
    if (event?.name !== "AuthorizationUsed") continue;
    const nextBytes = events.has(index + 1) ? events.get(index + 1) : (await state.events(contract.contractKey, [index + 1])).get(index + 1);
    const next = decode(nextBytes);
    const by = `${event.authorizer.tag === 0 ? "account-hash" : "hash"}-${short(event.authorizer.hash)}`;
    const paired = next?.name === "Transfer" && next.sender.tag === event.authorizer.tag && next.sender.hash === event.authorizer.hash;
    line(paired ? "ok" : "fail", `event #${index}: AuthorizationUsed by ${by} is ${paired ? "" : "NOT "}followed by its Transfer`);
    if (event.authorizer.tag !== 0 || !HEX64.test(event.nonce)) {
      line("info", `event #${index}: not an account with a 32-byte nonce, so its used_nonces entry is not checked`);
      continue;
    }
    const itemKey = usedNonceItemKey(event.authorizer.hash, event.nonce);
    const address = dictionaryAddress(contract.usedNoncesURef, itemKey);
    const byNode = await state.nodeItem(`the used_nonces entry of event #${index}`, contract.usedNoncesURef, itemKey);
    const marked = byNode?.address === address && byNode.parsed === true;
    const found = byNode ? `the node derives ${byNode.address}, value ${JSON.stringify(byNode.parsed)}` : "the node has no such entry";
    line(marked ? "ok" : "fail", `event #${index}: used_nonces item key ${itemKey}, ${address}; ${found}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  probeMainnetWcspr(process.argv.slice(2)).then(
    code => {
      process.exitCode = code;
    },
    (err: unknown) => {
      if (err instanceof ProbeUsageError) console.error(`[probe-mainnet-wcspr] ${err.message}\n\n${USAGE}`);
      else console.error(`[probe-mainnet-wcspr] ${errorText(err)}`);
      process.exitCode = 1;
    },
  );
}
