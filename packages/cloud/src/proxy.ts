import http from "node:http";
import type { Request, Response } from "express";

/**
 * Reverse proxy to an in-process gateway on 127.0.0.1 (billing at /pay, tenants
 * at /g/<slug>). Streams both ways, drops hop-by-hop headers, never follows
 * redirects, caps the request body and the time.
 */

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function withoutHopByHop(headers: http.IncomingHttpHeaders): http.OutgoingHttpHeaders {
  const listed = new Set(
    String(headers.connection ?? "")
      .split(",")
      .map(h => h.trim().toLowerCase())
      .filter(Boolean),
  );
  const out: http.OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined || HOP_BY_HOP.has(name) || listed.has(name)) continue;
    out[name] = value;
  }
  return out;
}

export interface ProxyTarget {
  port: number;
  /** Path (with query) on the target, e.g. "/mcp". */
  path: string;
}

export interface ProxyOptions {
  resolve: (req: Request) => ProxyTarget | undefined;
  maxBodyBytes: number;
  timeoutMs: number;
}

function jsonError(res: Response, status: number, code: string, message: string): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.status(status).json({ error: { code, message } });
}

export function createProxyHandler(opts: ProxyOptions): (req: Request, res: Response) => void {
  return (req, res) => {
    const target = opts.resolve(req);
    if (!target) return jsonError(res, 404, "not_found", "not found");
    const declared = Number(req.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > opts.maxBodyBytes) return jsonError(res, 413, "too_large", "request body too large");

    const headers = withoutHopByHop(req.headers);
    const prior = req.get("x-forwarded-for");
    const client = req.socket.remoteAddress ?? "";
    headers["x-forwarded-for"] = prior ? `${prior}, ${client}` : client;
    headers["x-forwarded-proto"] = req.get("x-forwarded-proto") ?? (req.secure ? "https" : "http");
    headers["x-forwarded-host"] = req.get("x-forwarded-host") ?? req.get("host") ?? "";

    let finished = false;
    /** The proxy answered itself (413, 504): ignore what the aborted upstream request does next. */
    let answered = false;
    const upstream = http.request({ host: "127.0.0.1", port: target.port, method: req.method, path: target.path, headers }, upstreamRes => {
      if (answered) {
        upstreamRes.resume();
        return;
      }
      res.status(upstreamRes.statusCode ?? 502);
      for (const [name, value] of Object.entries(withoutHopByHop(upstreamRes.headers))) {
        if (value !== undefined) res.setHeader(name, value as string | string[]);
      }
      upstreamRes.pipe(res);
      upstreamRes.on("end", () => {
        finished = true;
        clearTimeout(timer);
      });
    });
    const timer = setTimeout(() => {
      if (finished) return;
      answered = true;
      upstream.destroy(new Error("proxy timeout"));
      jsonError(res, 504, "timeout", "the gateway did not answer in time");
    }, opts.timeoutMs);
    upstream.on("error", () => {
      clearTimeout(timer);
      if (answered) return;
      if (!res.headersSent) jsonError(res, 502, "bad_gateway", "the gateway is not reachable");
      else res.destroy();
    });
    res.on("close", () => {
      clearTimeout(timer);
      if (!finished) upstream.destroy();
    });

    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > opts.maxBodyBytes && !answered) {
        answered = true;
        req.unpipe(upstream);
        upstream.destroy();
        clearTimeout(timer);
        jsonError(res, 413, "too_large", "request body too large");
        req.resume();
      }
    });
    req.pipe(upstream);
  };
}
