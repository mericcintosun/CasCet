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
/** Keys one limiter tracks at most; a new key above this is refused (429) until the window turns. */
export const MAX_RATE_KEYS = 100_000;

/**
 * express-rate-limit store: a fixed window per key that starts at the key's
 * first request, in this process only. It holds at most `maxKeys` keys, so a
 * flood of new keys (many IPv6 /64s) cannot grow memory without bound: when
 * full, a key without a window is refused until old windows end.
 */
export class FixedWindowStore implements Store {
  /** Counts live in this store only (express-rate-limit uses this to spot double counting). */
  readonly localKeys = true;
  readonly #maxKeys: number;
  readonly #now: () => number;
  readonly #windows = new Map<string, { start: number; hits: number }>();
  #windowMs = RATE_WINDOW_MS;
  #lastSweep: number;

  constructor(maxKeys: number = MAX_RATE_KEYS, now: () => number = Date.now) {
    this.#maxKeys = maxKeys;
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
    if (!w || now - w.start >= this.#windowMs) {
      if (!w && this.#windows.size >= this.#maxKeys) {
        // Over every limit, without storing the key.
        return { totalHits: Number.MAX_SAFE_INTEGER, resetTime: new Date(now + this.#windowMs) };
      }
      w = { start: now, hits: 0 };
      this.#windows.set(key, w);
    }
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
  /** The bucket a request counts in: byIp, byAccount or byAgent. */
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
      // That check looks for "req.ip" in the key function's source. byIp already
      // counts IPv6 per /64 and IPv4-mapped addresses as IPv4 (ipKey below).
      keyGeneratorIpFallback: false,
    },
  };
}

/**
 * The rate-limit key of an address: IPv4 as is (also when written as
 * ::ffff:a.b.c.d), IPv6 cut to its /64, since one host usually holds a whole /64.
 */
export function ipKey(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1]!;
  if (net.isIP(address) !== 6) return address;
  const [head = "", tail = ""] = address.toLowerCase().split("%")[0]!.split("::");
  const left = head ? head.split(":") : [];
  const right = address.includes("::") ? (tail ? tail.split(":") : []) : [];
  const groups = address.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return `${groups
    .slice(0, 4)
    .map(g => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

/**
 * Rate-limit key: the client IP, IPv6 per /64. `req.ip` follows the app's
 * "trust proxy" (TRUST_PROXY in server.ts): only the reverse proxy on this host
 * is trusted, so the key is the address that proxy saw. Clients therefore do not
 * share the proxy's own address as one bucket, and an address a client writes
 * into X-Forwarded-For is not taken as its key.
 */
export const byIp = (req: Request): string => ipKey(req.ip ?? req.socket.remoteAddress ?? "unknown");

/** Rate-limit key after sign-in: the account (falls back to the IP). */
export const byAccount = (req: Request): string => (req.cloud ? `acc:${req.cloud.accountId}` : byIp(req));

/** Rate-limit key of an agent-signed request: the agent key (falls back to the IP). */
export const byAgent = (req: Request): string => (req.agent ? `agent:${req.agent.publicKey}` : byIp(req));
