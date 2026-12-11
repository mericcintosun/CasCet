import type { NextFunction, Request, RequestHandler, Response } from "express";

/** In-memory fixed-window rate limit per key (one process). */
export function rateLimit(opts: { perMinute: number; key: (req: Request) => string; windowMs?: number }): RequestHandler {
  const windowMs = opts.windowMs ?? 60_000;
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = Date.now();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastSweep > windowMs) {
      for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
      lastSweep = now;
    }
    const key = opts.key(req);
    let w = windows.get(key);
    if (!w || now - w.start >= windowMs) {
      w = { start: now, count: 0 };
      windows.set(key, w);
    }
    w.count++;
    if (w.count > opts.perMinute) {
      res.set("retry-after", String(Math.max(1, Math.ceil((w.start + windowMs - now) / 1000))));
      res.status(429).json({ error: { code: "rate_limited", message: "too many requests; try again later" } });
      return;
    }
    next();
  };
}

/** Rate-limit key: the client IP (Express `req.ip`, which honours `trust proxy`). */
export const byIp = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? "unknown";
