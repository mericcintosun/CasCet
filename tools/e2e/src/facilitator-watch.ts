import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Weekly watch of the hosted CSPR.cloud facilitator's GET /supported, the
 * facilitator the January payment path settles through
 * (.github/workflows/facilitator-watch.yml). One unauthenticated GET: no key,
 * no node, nothing signed.
 *
 * It fails (exit 1) when the answer cannot be read, when it no longer lists the
 * `exact` scheme on casper:casper or casper:casper-test, or when its shape
 * differs from the answer recorded on 2026-12-11:
 *
 *   { "kinds": [{ "x402Version": 2, "scheme": "exact", "network": "casper:casper-test" },
 *               { "x402Version": 2, "scheme": "exact", "network": "casper:casper" }],
 *     "extensions": [],
 *     "signers": { "casper:*": ["<account hash>", …] } }
 *
 * Between 2026-11-01 and 2026-12-11 the answer lost `kinds[].extra.feePayer`
 * without notice, and the hosted rehearsal in tools/e2e stopped working; this
 * check names such a change within a week. Changed signer hashes are printed,
 * not refused: demo-real finds the testnet one on-chain (demo-matrix.ts).
 *
 * Self-contained (node: imports only), so CI runs it with plain `node` (type
 * stripping) and installs nothing.
 *
 *   pnpm --filter @cascet/e2e facilitator-watch [--url <facilitator url>]
 */

/** The hosted facilitator. */
export const DEFAULT_WATCH_URL = "https://x402-facilitator.cspr.cloud";

/** The networks the hosted facilitator must keep settling `exact` payments on. */
export const WATCHED_NETWORKS = ["casper:casper", "casper:casper-test"] as const;

/** The date of the answer whose shape the watch expects (tools/e2e/src/hosted-supported-fixtures.ts). */
export const EXPECTED_SHAPE_DATE = "2026-12-11";

/** The key the answer lists its signers under: x402 v2's CAIP family of Casper. */
const SIGNER_FAMILY = "casper:*";
const TOP_LEVEL_FIELDS = ["kinds", "extensions", "signers"];
const KIND_FIELDS = ["x402Version", "scheme", "network"];
const ACCOUNT_HASH = /^[0-9a-f]{64}$/;

const USAGE = `usage: pnpm --filter @cascet/e2e facilitator-watch [--url <facilitator url>]

Reads GET <url>/supported (default ${DEFAULT_WATCH_URL}) without credentials and fails when it no
longer lists the exact scheme on ${WATCHED_NETWORKS.join(" and ")}, or when its shape differs from
the answer recorded on ${EXPECTED_SHAPE_DATE} (tools/e2e/src/hosted-supported-fixtures.ts).`;

/** What to do after a red run; printed once under the problems. */
export const NEXT_STEP =
  "Compare the answer with tools/e2e/src/hosted-supported-fixtures.ts, adapt the hosted fee payer lookup in " +
  "tools/e2e/src/demo-matrix.ts, then record the new answer there and in this watch, and ask MAKE whether the change was announced.";

/** The parts of one GET /supported answer, checked. */
export interface SupportedReport {
  /** Why the watch fails: an unreadable part, a dropped network or a changed shape. Empty when it passes. */
  problems: string[];
  /** Each kind as "<scheme> <network> (x402 v<version>)". */
  kinds: string[];
  extensions: string[];
  /** The signer lists by key, as listed. */
  signers: Record<string, string[]>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** C0 and C1 control characters, DEL, and the Unicode line and paragraph separators. */
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

/**
 * Text from the answer, safe to print on one log line: each control character
 * becomes a \uXXXX escape. The answer is untrusted, and a line break in it
 * would start a new log line, which GitHub Actions runs as a workflow command
 * (::notice::, ::add-mask::, ::stop-commands::).
 */
export function printable(text: string): string {
  return text.replace(UNPRINTABLE, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** A value for a message: a short JSON form, printable. */
function show(value: unknown): string {
  let text: string;
  try {
    text = JSON.stringify(value) ?? String(value);
  } catch {
    text = String(value);
  }
  text = printable(text);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}

/** The fields of `object` that are not in `expected`, and the expected ones it lacks. */
function fieldDiff(object: Record<string, unknown>, expected: readonly string[]): { added: string[]; missing: string[] } {
  const keys = Object.keys(object);
  return { added: keys.filter(key => !expected.includes(key)), missing: expected.filter(key => !Object.hasOwn(object, key)) };
}

/**
 * Check one GET /supported answer (the parsed JSON body) against the networks
 * the January path needs and the shape recorded on 2026-12-11. Every string
 * the report takes from the answer is {@link printable}.
 */
export function checkSupported(body: unknown): SupportedReport {
  const report: SupportedReport = { problems: [], kinds: [], extensions: [], signers: {} };
  const problem = (text: string) => report.problems.push(text);
  if (!isRecord(body)) {
    problem(`the answer is ${show(body)}, not a JSON object with kinds, extensions and signers`);
    return report;
  }
  const top = fieldDiff(body, TOP_LEVEL_FIELDS);
  for (const field of top.missing) problem(`the answer has no \`${field}\` field any more`);
  for (const field of top.added) problem(`the answer has a new top-level field \`${printable(field)}\``);

  // kinds: exactly the exact scheme on the watched networks, x402 v2, with no other field.
  const exact = new Set<string>();
  if (Object.hasOwn(body, "kinds")) {
    const kinds = body["kinds"];
    if (!Array.isArray(kinds)) {
      problem(`\`kinds\` is ${show(kinds)}, not a list`);
    } else {
      const seen = new Set<string>();
      kinds.forEach((kind, i) => {
        if (!isRecord(kind)) {
          problem(`\`kinds[${i}]\` is ${show(kind)}, not an object`);
          return;
        }
        const { x402Version, scheme, network } = kind;
        const label = `${typeof scheme === "string" ? printable(scheme) : show(scheme)} ${typeof network === "string" ? printable(network) : show(network)}`;
        report.kinds.push(`${label} (x402 v${show(x402Version)})`);
        const fields = fieldDiff(kind, KIND_FIELDS);
        for (const field of fields.missing) problem(`\`kinds[${i}]\` (${label}) has no \`${field}\` field any more`);
        for (const field of fields.added) problem(`\`kinds[${i}]\` (${label}) has a new field \`${printable(field)}\`: ${show(kind[field])}`);
        if (Object.hasOwn(kind, "x402Version") && x402Version !== 2) problem(`\`kinds[${i}].x402Version\` (${label}) is ${show(x402Version)}, not 2`);
        if (typeof scheme !== "string" || typeof network !== "string") {
          if (Object.hasOwn(kind, "scheme") && Object.hasOwn(kind, "network")) problem(`\`kinds[${i}]\` names its scheme and network as ${show([scheme, network])}, not as text`);
          return;
        }
        if (seen.has(label)) problem(`\`kinds\` lists ${label} twice`);
        seen.add(label);
        if (scheme === "exact" && (WATCHED_NETWORKS as readonly string[]).includes(network)) {
          if (x402Version === 2) exact.add(network);
        } else {
          problem(`\`kinds\` lists a new kind: ${label}`);
        }
      });
    }
    for (const network of WATCHED_NETWORKS) {
      if (!exact.has(network)) problem(`\`kinds\` no longer lists the exact scheme on ${network} with x402 v2`);
    }
  }

  // extensions: none on 2026-12-11. A payment-flow extension changes how gateways must settle.
  if (Object.hasOwn(body, "extensions")) {
    const extensions = body["extensions"];
    if (!Array.isArray(extensions)) {
      problem(`\`extensions\` is ${show(extensions)}, not a list`);
    } else {
      report.extensions = extensions.map(extension => (typeof extension === "string" ? printable(extension) : show(extension)));
      if (extensions.length > 0) problem(`\`extensions\` now lists ${report.extensions.join(", ")} (it listed none)`);
    }
  }

  // signers: one list, under "casper:*", of account hashes.
  if (Object.hasOwn(body, "signers")) {
    const signers = body["signers"];
    if (!isRecord(signers)) {
      problem(`\`signers\` is ${show(signers)}, not an object`);
    } else {
      for (const [rawKey, list] of Object.entries(signers)) {
        const key = printable(rawKey);
        if (rawKey !== SIGNER_FAMILY) problem(`\`signers\` has a new key \`${key}\``);
        if (!Array.isArray(list)) {
          problem(`\`signers["${key}"]\` is ${show(list)}, not a list`);
          continue;
        }
        report.signers[key] = list.map(signer => (typeof signer === "string" ? printable(signer) : show(signer)));
        if (list.length === 0) problem(`\`signers["${key}"]\` is empty`);
        list.forEach((signer, i) => {
          if (typeof signer !== "string" || !ACCOUNT_HASH.test(signer)) {
            problem(`\`signers["${key}"][${i}]\` is ${show(signer)}, not an account hash (64 lower-case hex)`);
          }
        });
      }
      if (!Object.hasOwn(signers, SIGNER_FAMILY)) problem(`\`signers\` has no \`${SIGNER_FAMILY}\` list any more`);
    }
  }
  return report;
}

/** The `fetch` the watch uses (injected in tests). */
export type WatchFetch = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface WatchDeps {
  fetchImpl?: WatchFetch;
  log?: (line: string) => void;
  /** Timeout of the GET. Default 15 s. */
  timeoutMs?: number;
}

/** A command-line mistake: printed with the usage. */
export class WatchUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WatchUsageError";
  }
}

/** `--url <url>`, `--url=<url>` and `--help`; a leading `--` (pnpm's) is dropped. */
function parseArgs(argvIn: readonly string[]): { url: string; help: boolean } {
  const argv = argvIn[0] === "--" ? argvIn.slice(1) : [...argvIn];
  let url: string | undefined;
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--help") help = true;
    else if (arg === "--url" || arg.startsWith("--url=")) {
      if (url !== undefined) throw new WatchUsageError("--url is given twice; give it once");
      url = arg === "--url" ? argv[++i] : arg.slice("--url=".length);
      if (url === undefined || url === "") throw new WatchUsageError("--url needs a value: the facilitator's base URL");
    } else throw new WatchUsageError(`unknown argument ${show(arg)}; only --url and --help are accepted`);
  }
  const base = (url ?? DEFAULT_WATCH_URL).replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new WatchUsageError(`--url must be an http(s) URL, got ${show(url)}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new WatchUsageError(`--url must be an http(s) URL, got ${show(url)}`);
  return { url: base, help };
}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * The watch for `argv`; resolves to the exit code: 0 when the answer lists
 * both networks in the recorded shape, 1 otherwise. In GitHub Actions
 * (GITHUB_ACTIONS=true) every problem is also an error annotation.
 */
export async function facilitatorWatch(
  argv: readonly string[],
  env: Record<string, string | undefined>,
  deps: WatchDeps = {},
): Promise<number> {
  const log = deps.log ?? ((line: string) => console.log(line));
  const { url, help } = parseArgs(argv);
  if (help) {
    log(USAGE);
    return 0;
  }
  const doFetch: WatchFetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  const endpoint = `${url}/supported`;
  const annotate = env["GITHUB_ACTIONS"] === "true";
  const fail = (problems: readonly string[]): number => {
    for (const problem of problems) {
      // A problem can also quote an error message, so it is made printable here as well.
      const text = printable(problem);
      log(`problem: ${text}`);
      // Workflow-command escaping of the message: %, CR and LF.
      if (annotate) log(`::error title=Hosted facilitator /supported::${text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`);
    }
    log(NEXT_STEP);
    return 1;
  };

  log(`GET ${endpoint}`);
  let text: string;
  try {
    const response = await doFetch(endpoint, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(deps.timeoutMs ?? 15_000) });
    if (!response.ok) return fail([`GET ${endpoint} answered HTTP ${response.status}; run the watch again later to tell an outage from a change`]);
    text = await response.text();
  } catch (err) {
    return fail([`GET ${endpoint} failed (${errorText(err)}); run the watch again later to tell an outage from a change`]);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail([`GET ${endpoint} answered ${show(text)}, which is not JSON`]);
  }

  const report = checkSupported(body);
  log(`kinds: ${report.kinds.length > 0 ? report.kinds.join(", ") : "none"}`);
  log(`extensions: ${report.extensions.length > 0 ? report.extensions.join(", ") : "none"}`);
  for (const [key, list] of Object.entries(report.signers)) log(`signers ${key}: ${list.length > 0 ? list.join(", ") : "none"}`);
  if (report.problems.length > 0) return fail(report.problems);
  log(`OK: the exact scheme on ${WATCHED_NETWORKS.join(" and ")}, in the shape recorded on ${EXPECTED_SHAPE_DATE}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  facilitatorWatch(process.argv.slice(2), process.env).then(
    code => {
      process.exitCode = code;
    },
    (err: unknown) => {
      if (err instanceof WatchUsageError) console.error(`[facilitator-watch] ${err.message}\n\n${USAGE}`);
      else console.error(`[facilitator-watch] ${errorText(err)}`);
      process.exitCode = 1;
    },
  );
}
