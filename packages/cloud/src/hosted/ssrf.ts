import dns from "node:dns";
import net from "node:net";
import { Agent, buildConnector, fetch as undiciFetch } from "undici";

/**
 * SSRF-safe fetch for hosted upstreams (design §7.4). The check runs at
 * connect time on the address actually connected to, so a DNS answer that
 * changes between a check and the connect (rebinding) cannot slip through.
 * Uses its own undici Agent; never the global dispatcher.
 */

export const SSRF_CODE = "ESSRFBLOCKED";
export const MAX_UPSTREAM_RESPONSE_BYTES = 4 * 1024 * 1024;

const V4: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const V6: Array<[string, number]> = [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
];

export interface GuardOptions {
  /** Extra addresses to refuse (the VPS's own public IPs). */
  blockedIps?: string[];
  /** Allow loopback targets (127.0.0.0/8, ::1) by literal: the dev flag for tests and the e2e only. */
  allowLoopback?: boolean;
  /** Name resolver (tests). Default dns.lookup with all: true. */
  resolve?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

function ssrfError(message: string): Error {
  return Object.assign(new Error(message), { code: SSRF_CODE });
}

function isLoopbackIp(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return address.startsWith("127.");
  return family === 6 && (address === "::1" || /^::ffff:127\./i.test(address));
}

/** A predicate that is true for every address a hosted upstream may not reach. */
export function addressFilter(opts: Pick<GuardOptions, "blockedIps"> = {}): (address: string) => boolean {
  const block = new net.BlockList();
  for (const [a, p] of V4) block.addSubnet(a, p, "ipv4");
  for (const [a, p] of V6) block.addSubnet(a, p, "ipv6");
  for (const ip of opts.blockedIps ?? []) {
    const family = net.isIP(ip);
    if (family === 4) block.addAddress(ip, "ipv4");
    else if (family === 6) block.addAddress(ip, "ipv6");
  }
  return (address: string) => {
    const family = net.isIP(address);
    if (family === 6) {
      const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
      if (mapped) return block.check(mapped[1]!, "ipv4");
      if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(address)) return true; // hex form of a mapped IPv4
      return block.check(address, "ipv6");
    }
    return family === 4 ? block.check(address, "ipv4") : true;
  };
}

const defaultResolve = (hostname: string) =>
  new Promise<Array<{ address: string; family: number }>>((resolve, reject) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => (err ? reject(err) : resolve(addresses)));
  });

type LookupCallback = (err: Error | null, address?: string | Array<{ address: string; family: number }>, family?: number) => void;

/** A `lookup` for net.connect that refuses the whole answer if ANY address is not public. */
export function guardedLookup(opts: GuardOptions = {}) {
  const blocked = addressFilter(opts);
  const resolve = opts.resolve ?? defaultResolve;
  return (hostname: string, options: { all?: boolean } | undefined, callback: LookupCallback): void => {
    resolve(hostname).then(
      addresses => {
        if (addresses.length === 0) return callback(Object.assign(new Error(`no address for ${hostname}`), { code: "ENOTFOUND" }));
        const bad = addresses.find(a => blocked(a.address) && !(opts.allowLoopback && isLoopbackIp(a.address)));
        if (bad) return callback(ssrfError(`refused: ${hostname} resolves to a non-public address`));
        if (options?.all) return callback(null, addresses);
        return callback(null, addresses[0]!.address, addresses[0]!.family);
      },
      err => callback(err as Error),
    );
  };
}

export interface GuardedFetch {
  fetch: typeof fetch;
  agent: Agent;
  close(): Promise<void>;
}

/**
 * fetch through an Agent whose connector refuses IP literals (except loopback
 * with `allowLoopback`) and non-public name answers, with connect/header/body
 * timeouts, a 4 MiB response cap, and redirects never followed.
 */
export function createGuardedFetch(opts: GuardOptions & { maxResponseSize?: number } = {}): GuardedFetch {
  const base = buildConnector({ lookup: guardedLookup(opts) as never, timeout: 5000 });
  const agent = new Agent({
    connect(connectOpts, cb) {
      const host = String(connectOpts.hostname).replace(/^\[|\]$/g, "");
      if (net.isIP(host) && !(opts.allowLoopback && isLoopbackIp(host))) {
        return cb(ssrfError(`refused: IP literal ${host}`), null);
      }
      return base(connectOpts, cb);
    },
    headersTimeout: 15_000,
    bodyTimeout: 30_000,
    maxResponseSize: opts.maxResponseSize ?? MAX_UPSTREAM_RESPONSE_BYTES,
  });
  const guarded = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
    undiciFetch(input as never, { ...(init as object), redirect: "manual", dispatcher: agent } as never)) as unknown as typeof fetch;
  return { fetch: guarded, agent, close: () => agent.close() };
}

/** True when `err` (or its cause) is an SSRF refusal. */
export function isSsrfRefusal(err: unknown): boolean {
  for (let e = err as { code?: unknown; cause?: unknown } | undefined, i = 0; e && i < 5; e = e.cause as typeof e, i++) {
    if (e.code === SSRF_CODE) return true;
  }
  return false;
}
