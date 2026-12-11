import { Resolver } from "node:dns/promises";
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
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const V6: Array<[string, number]> = [
  ["::", 96], // unspecified, loopback and IPv4-compatible (::a.b.c.d)
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 32], // Teredo
  ["2002::", 16], // 6to4 (carries an IPv4 address)
  ["fec0::", 10],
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
  /** Name resolver (tests). Default: c-ares A + AAAA lookups (off the libuv thread pool), 3 s. */
  resolve?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  /** DNS servers for the default resolver (e.g. ["127.0.0.53"]); empty = the system's. */
  dnsServers?: string[];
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
  for (const entry of opts.blockedIps ?? []) {
    const [ip = "", prefix] = entry.split("/");
    const family = net.isIP(ip);
    const type = family === 4 ? "ipv4" : "ipv6";
    if (family === 0) continue; // the config refuses these
    if (prefix === undefined) block.addAddress(ip, type);
    else block.addSubnet(ip, Number(prefix), type);
  }
  return (address: string) => {
    const family = net.isIP(address);
    if (family === 6) {
      const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
      if (mapped) return block.check(mapped[1]!, "ipv4");
      if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(address)) return true; // hex form of a mapped IPv4
      const sixToFour = embedded6to4(address);
      if (sixToFour && block.check(sixToFour, "ipv4")) return true;
      return block.check(address, "ipv6");
    }
    return family === 4 ? block.check(address, "ipv4") : true;
  };
}

/** The IPv4 address inside a 6to4 address (2002:AABB:CCDD::/48), if it is one. */
function embedded6to4(address: string): string | undefined {
  const m = /^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(:|$)/i.exec(address);
  if (!m) return undefined;
  const hi = Number.parseInt(m[1]!, 16);
  const lo = Number.parseInt(m[2]!, 16);
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

export const DNS_TIMEOUT_MS = 3000;

/**
 * A + AAAA through c-ares (never the 4-thread libuv pool that fs and crypto
 * share), both in parallel, the whole lookup capped at 3 s.
 */
export function caresResolve(servers: string[] = []): (hostname: string) => Promise<Array<{ address: string; family: number }>> {
  const resolver = new Resolver({ timeout: DNS_TIMEOUT_MS, tries: 1 });
  if (servers.length > 0) resolver.setServers(servers);
  return async hostname => {
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        resolver.cancel();
        reject(Object.assign(new Error(`DNS lookup of ${hostname} timed out`), { code: "ETIMEOUT" }));
      }, DNS_TIMEOUT_MS);
    });
    try {
      const [v4, v6] = await Promise.race([Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]), deadline]);
      const out = [
        ...(v4.status === "fulfilled" ? v4.value.map(address => ({ address, family: 4 })) : []),
        ...(v6.status === "fulfilled" ? v6.value.map(address => ({ address, family: 6 })) : []),
      ];
      if (out.length === 0) {
        const reason = v4.status === "rejected" ? (v4.reason as Error) : undefined;
        throw Object.assign(new Error(`no address for ${hostname}`), { code: (reason as { code?: string } | undefined)?.code ?? "ENOTFOUND" });
      }
      return out;
    } finally {
      clearTimeout(timer);
    }
  };
}

type LookupCallback = (err: Error | null, address?: string | Array<{ address: string; family: number }>, family?: number) => void;

/** A `lookup` for net.connect that refuses the whole answer if ANY address is not public. */
export function guardedLookup(opts: GuardOptions = {}) {
  const blocked = addressFilter(opts);
  const resolve = opts.resolve ?? caresResolve(opts.dnsServers);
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

/**
 * A fixed, short reason for an upstream failure. Never the upstream's own text:
 * an error body is chosen by whoever runs the upstream, so it is not echoed to
 * the caller (the detail goes to the service log only).
 */
export function upstreamFailure(err: unknown): string {
  if (isSsrfRefusal(err)) return "non_public_address";
  const chain: Array<{ code?: unknown; name?: unknown; message?: unknown }> = [];
  for (let e = err as { cause?: unknown } | undefined, i = 0; e && typeof e === "object" && i < 6; e = e.cause as typeof e, i++) {
    chain.push(e as { code?: unknown; name?: unknown; message?: unknown });
  }
  for (const e of chain) {
    if (typeof e.code === "number" && e.code >= 100 && e.code <= 599) return `http_status ${e.code}`;
    const status = typeof e.message === "string" ? /\bHTTP (\d{3})\b/.exec(e.message) : null;
    if (status) return `http_status ${status[1]}`;
  }
  const codes = chain.map(e => String(e.code ?? ""));
  const names = chain.map(e => String(e.name ?? ""));
  const messages = chain.map(e => String(e.message ?? ""));
  if (codes.some(c => /CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(c))) return "tls";
  if (
    names.some(n => n === "AbortError" || n === "TimeoutError") ||
    codes.some(c => /TIMEOUT|ETIMEDOUT/.test(c)) ||
    messages.some(m => /timed out|timeout/i.test(m))
  ) {
    return "timeout";
  }
  if (codes.some(c => ["ENOTFOUND", "EAI_AGAIN", "ENODATA", "ESERVFAIL", "ENOTIMP", "EREFUSED"].includes(c))) return "dns";
  if (codes.some(c => ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "EPIPE", "UND_ERR_SOCKET"].includes(c))) return "unreachable";
  return "not_mcp";
}
