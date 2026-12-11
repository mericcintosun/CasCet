import net from "node:net";
import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Keys one limiter tracks at most; a new key above this is refused (429) until the window turns. */
export const MAX_RATE_KEYS = 100_000;

/** In-memory fixed-window rate limit per key (one process). */
export function rateLimit(opts: { perMinute: number; key: (req: Request) => string; windowMs?: number; maxKeys?: number }): RequestHandler {
  const windowMs = opts.windowMs ?? 60_000;
  const maxKeys = opts.maxKeys ?? MAX_RATE_KEYS;
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = Date.now();
  const tooMany = (res: Response, retryS: number) => {
    res.set("retry-after", String(Math.max(1, retryS)));
    res.status(429).json({ error: { code: "rate_limited", message: "too many requests; try again later" } });
  };
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastSweep > windowMs) {
      for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
      lastSweep = now;
    }
    const key = opts.key(req);
    let w = windows.get(key);
    if (!w || now - w.start >= windowMs) {
      if (!w && windows.size >= maxKeys) return tooMany(res, Math.ceil(windowMs / 1000));
      w = { start: now, count: 0 };
      windows.set(key, w);
    }
    w.count++;
    if (w.count > opts.perMinute) return tooMany(res, Math.ceil((w.start + windowMs - now) / 1000));
    next();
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

/** Rate-limit key: the client IP (Express `req.ip`, which honours `trust proxy`), IPv6 per /64. */
export const byIp = (req: Request): string => ipKey(req.ip ?? req.socket.remoteAddress ?? "unknown");

/** Rate-limit key after sign-in: the account (falls back to the IP). */
export const byAccount = (req: Request): string => (req.cloud ? `acc:${req.cloud.accountId}` : byIp(req));

/** Rate-limit key of an agent-signed request: the agent key (falls back to the IP). */
export const byAgent = (req: Request): string => (req.agent ? `agent:${req.agent.publicKey}` : byIp(req));
