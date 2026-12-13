import net from "node:net";
import type { Request } from "express";
import type { AugmentedRequest, ClientRateLimitInfo, Options, Store } from "express-rate-limit";

/**
 * HTTP rate limits. express-rate-limit is the only limiter: each module creates
 * its limiters with `rateLimit(limitOptions(...))` next to the routes they guard.
 * This file holds what they share: the one-minute window, the store that counts
 * (a fixed window per key, a bounded number of keys), the 429 answer, and the
 * keys (client IP behind the local proxy, signed-in account, agent key).
 */

export const RATE_WINDOW_MS = 60_000;
/** Keys one limiter tracks at most; when full, a new key pushes out the least recently used one. */
export const MAX_RATE_KEYS = 100_000;

/**
 * express-rate-limit store: a fixed window per key that starts at the key's
 * first request, in this process only. It holds at most `maxKeys` keys, so a
 * flood of new keys (many IPv6 /64s) cannot grow memory without bound. When
 * full, the key used least recently is forgotten to make room: a newcomer is
 * always counted, never refused, and a client that keeps sending stays recent,
 * so it keeps its count (and its 429) until its own window ends.
 */
export class FixedWindowStore implements Store {
  /** Counts live in this store only (express-rate-limit uses this to spot double counting). */
  readonly localKeys = true;
  readonly #maxKeys: number;
  readonly #now: () => number;
  /** In least recently used order: increment moves its key to the end. */
  readonly #windows = new Map<string, { start: number; hits: number }>();
  #windowMs = RATE_WINDOW_MS;
  #lastSweep: number;

  constructor(maxKeys: number = MAX_RATE_KEYS, now: () => number = Date.now) {
    this.#maxKeys = Math.max(1, maxKeys);
    this.#now = now;
    this.#lastSweep = now();
  }

  init(options: Options): void {
    this.#windowMs = options.windowMs;
  }

  get(key: string): ClientRateLimitInfo | undefined {
    const w = this.#windows.get(key);
    if (!w || this.#now() - w.start >= this.#windowMs) return undefined;
    return { totalHits: w.hits, resetTime: new Date(w.start + this.#windowMs) };
  }

  increment(key: string): ClientRateLimitInfo {
    const now = this.#now();
    if (now - this.#lastSweep > this.#windowMs) {
      for (const [k, w] of this.#windows) if (now - w.start >= this.#windowMs) this.#windows.delete(k);
      this.#lastSweep = now;
    }
    let w = this.#windows.get(key);
    // Taken out and put back last: the Map stays in least recently used order.
    if (w) this.#windows.delete(key);
    if (!w || now - w.start >= this.#windowMs) w = { start: now, hits: 0 };
    if (this.#windows.size >= this.#maxKeys) {
      // Full: forget the least recently used key instead of refusing this one.
      const oldest = this.#windows.keys().next();
      if (!oldest.done) this.#windows.delete(oldest.value);
    }
    this.#windows.set(key, w);
    w.hits++;
    return { totalHits: w.hits, resetTime: new Date(w.start + this.#windowMs) };
  }

  decrement(key: string): void {
    const w = this.#windows.get(key);
    if (w && w.hits > 0) w.hits--;
  }

  resetKey(key: string): void {
    this.#windows.delete(key);
  }

  resetAll(): void {
    this.#windows.clear();
  }
}

/** The 429 answer: a JSON error and Retry-After, the seconds until the key's window ends (at least 1). */
export const tooManyRequests: Options["handler"] = (req, res, _next, options) => {
  const resetAt = (req as AugmentedRequest)[options.requestPropertyName]?.resetTime?.getTime() ?? Date.now() + options.windowMs;
  res.set("retry-after", String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
  res.status(429).json({ error: { code: "rate_limited", message: "too many requests; try again later" } });
};

export interface LimitSpec {
  /** Requests per key per minute. */
  perMinute: number;
  /** The bucket a request counts in: byIp, byNetwork, byAccount or byAgent. */
  key: (req: Request) => string;
  /** Keys tracked at most (default MAX_RATE_KEYS). */
  maxKeys?: number;
}

/** express-rate-limit options for one limiter. Each call makes a new store: a store is never shared between limiters. */
export function limitOptions(spec: LimitSpec): Partial<Options> {
  return {
    windowMs: RATE_WINDOW_MS,
    limit: spec.perMinute,
    keyGenerator: spec.key,
    store: new FixedWindowStore(spec.maxKeys),
    handler: tooManyRequests,
    // No rate-limit headers on normal answers; the 429 sets Retry-After itself.
    standardHeaders: false,
    legacyHeaders: false,
    validate: {
      // That check looks for "req.ip" in the key function's source. The key
      // functions below already cut IPv6 to a prefix and read IPv4-mapped
      // addresses as IPv4 (ipKey).
      keyGeneratorIpFallback: false,
    },
  };
}

/** The eight 16-bit words of a valid IPv6 address (a zone id is dropped, a trailing dotted IPv4 part is converted). */
function ipv6Words(address: string): number[] {
  let text = address.toLowerCase().split("%")[0]!;
  const lastColon = text.lastIndexOf(":");
  const last = text.slice(lastColon + 1);
  if (last.includes(".")) {
    const [a = 0, b = 0, c = 0, d = 0] = last.split(".").map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = "", tail] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const fill: string[] = tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...fill, ...right].map(group => parseInt(group, 16));
}

/** An IPv4 address cut to its first `bits` bits ("a.b.c.0/24"); 32 bits gives the address as is. */
function ipv4Key(address: string, bits: number): string {
  if (bits >= 32) return address;
  const [a = 0, b = 0, c = 0, d = 0] = address.split(".").map(Number);
  const value = ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  const masked = bits <= 0 ? 0 : (value & (~0 << (32 - bits))) >>> 0;
  return `${masked >>> 24}.${(masked >>> 16) & 255}.${(masked >>> 8) & 255}.${masked & 255}/${bits}`;
}

/**
 * The rate-limit key of an address: IPv4 cut to `v4Bits` (default 32: the
 * address as is, also when written as ::ffff:a.b.c.d), IPv6 cut to `v6Bits`
 * (default /64, since one host usually holds a whole /64). Anything that is not
 * an IP address is its own key.
 */
export function ipKey(address: string, v6Bits = 64, v4Bits = 32): string {
  const kind = net.isIP(address);
  if (kind === 4) return ipv4Key(address, v4Bits);
  if (kind !== 6) return address;
  const words = ipv6Words(address);
  if (words.slice(0, 5).every(w => w === 0) && words[5] === 0xffff) {
    const [hi = 0, lo = 0] = words.slice(6);
    return ipv4Key(`${hi >>> 8}.${hi & 255}.${lo >>> 8}.${lo & 255}`, v4Bits);
  }
  const kept = words.slice(0, Math.ceil(v6Bits / 16)).map((word, i) => {
    const bits = Math.min(16, v6Bits - i * 16);
    return word & (0xffff << (16 - bits)) & 0xffff;
  });
  return `${kept.map(word => word.toString(16)).join(":")}::/${v6Bits}`;
}

/**
 * The network an address belongs to, for caps one network must not fill for
 * everybody: IPv4 per /24, IPv6 per /48 (a typical site allocation).
 */
export const networkKey = (address: string): string => ipKey(address, 48, 24);

/**
 * The client address: `req.ip` follows the app's "trust proxy" (TRUST_PROXY in
 * server.ts): only the reverse proxy on this host is trusted, so this is the
 * address that proxy saw. Clients therefore do not share the proxy's own
 * address as one bucket, and an address a client writes into X-Forwarded-For
 * is not taken as theirs.
 */
export const clientIp = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? "unknown";

/** Rate-limit key: the client IP, IPv6 per /64. */
export const byIp = (req: Request): string => ipKey(clientIp(req));

/**
 * Rate-limit key for a loose aggregate limit: the client's network, IPv4 per /24
 * and IPv6 per /48 (networkKey). It sits next to a per-IP limit, so a host that
 * rotates addresses inside its network still has one ceiling, while neighbours
 * keep their own per-IP budget below it.
 */
export const byNetwork = (req: Request): string => networkKey(clientIp(req));

/** Rate-limit key after sign-in: the account (falls back to the IP). */
export const byAccount = (req: Request): string => (req.cloud ? `acc:${req.cloud.accountId}` : byIp(req));

/** Rate-limit key of an agent-signed request: the agent key (falls back to the IP). */
export const byAgent = (req: Request): string => (req.agent ? `agent:${req.agent.publicKey}` : byIp(req));
