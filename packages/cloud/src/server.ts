import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { EnvSource } from "@cascet/core";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { accountHashOf, createAuth } from "./auth.js";
import { module as billingModule } from "./billing/index.js";
import { featureFlags, type CloudConfig } from "./config.js";
import { cloudLog, CloudHttpError, logSafe, sendError, type CloudContext, type CloudModule } from "./context.js";
import { openDb } from "./db.js";
import { module as hostedModule } from "./hosted/index.js";
import { createLedger } from "./ledger.js";
import { byIp, byNetwork, clientIp, limitOptions } from "./rate-limit.js";
import { module as supportModule } from "./support/index.js";
import { module as teamsModule } from "./teams/index.js";

export const CLOUD_VERSION = "0.0.0";

/**
 * Express "trust proxy": the service listens on loopback behind Caddy on the
 * same host, and only that hop is trusted. req.ip, the key of the IP rate limits,
 * is then the address Caddy saw. Caddy replaces any X-Forwarded-For a client
 * sends; were the header ever a chain, Express takes its right-most address that
 * is not loopback, so addresses a client adds in front change nothing.
 */
export const TRUST_PROXY = "loopback";

/** GET /health requests per minute per IP. */
export const HEALTH_PER_MINUTE = 300;
/** Sign-in requests (challenge and verify together) per minute per client IP, IPv6 per /64. */
export const AUTH_PER_MINUTE = 20;
/** Sign-in requests per minute per network (IPv4 /24, IPv6 /48), on top of the per-IP limit. */
export const AUTH_NETWORK_PER_MINUTE = 200;

export interface StartCloudOptions {
  /** Clock (tests). */
  now?: () => Date;
  /** Replace the modules (tests). Default: billing, hosted, teams, support. */
  modules?: CloudModule[];
  /** Sign-in requests per minute per client IP, IPv6 per /64 (default AUTH_PER_MINUTE; tests raise it). */
  authPerMinute?: number;
  /** Sign-in requests per minute per network, IPv4 /24 and IPv6 /48 (default AUTH_NETWORK_PER_MINUTE; tests raise it). */
  authNetworkPerMinute?: number;
  /** GET /v1/me and POST /v1/auth/logout requests per minute per IP (default 120; tests lower it). */
  sessionPerMinute?: number;
  /** Open sign-in challenge caps (tests lower them; see AuthDeps). */
  challengeCaps?: { perNetwork?: number; total?: number };
  /** Used agent nonce caps (tests lower them; see AuthDeps). */
  agentNonceCaps?: { perKey?: number; total?: number };
}

export interface RunningCloud {
  port: number;
  /** http://<host>:<port> */
  url: string;
  ctx: CloudContext;
  close(): Promise<void>;
}

/** Paths whose body the front never parses: proxies get the raw stream. */
function isProxied(path: string): boolean {
  return path === "/pay" || path.startsWith("/pay/") || path.startsWith("/g/");
}

export async function startCloud(config: CloudConfig, env: EnvSource, opts: StartCloudOptions = {}): Promise<RunningCloud> {
  const now = opts.now ?? (() => new Date());
  const db = openDb(join(config.dataDir, "cloud.db"));
  const ledger = createLedger(db, { graceDays: config.lapse.graceDays, suspendDays: config.lapse.suspendDays, now });
  const auth = createAuth({ config, db, ledger, now, challengeCaps: opts.challengeCaps, agentNonceCaps: opts.agentNonceCaps });
  const ctx: CloudContext = {
    config,
    flags: featureFlags(config, env),
    env,
    db,
    ledger,
    auth,
    now,
    log: cloudLog,
    audit(actor, action, target, detail) {
      db.sql
        .prepare("INSERT INTO audit_log(at, actor, action, target, detail_json) VALUES (?,?,?,?,?)")
        .run(now().toISOString(), actor, action, target ?? null, detail === undefined ? null : JSON.stringify(detail));
    },
  };

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", TRUST_PROXY);
  const json = express.json({
    limit: "64kb",
    verify: (req, _res, buf) => {
      (req as Request).rawBody = Buffer.from(buf);
    },
  });
  app.use((req, res, next) => (isProxied(req.path) ? next() : json(req, res, next)));

  // A monitor checks every few seconds at most; the count below is the only work.
  app.get("/health", rateLimit(limitOptions({ perMinute: HEALTH_PER_MINUTE, key: byIp })), (_req, res) => {
    const row = db.sql.prepare("SELECT COUNT(*) AS n FROM gateways WHERE status = 'active'").get() as { n: number };
    res.json({ ok: true, version: CLOUD_VERSION, network: config.network, tenants: Number(row.n) });
  });

  // Sign-in has two limits. Per client IP (IPv6 per /64), so a neighbour in the same ISP
  // delegation cannot use up another customer's budget; then a looser one per network
  // (IPv4 /24, IPv6 /48), so rotating /64s inside one allocation still has a ceiling.
  // The per-IP limit runs first: what it refuses never counts against the network,
  // so one busy /64 cannot drain the shared budget of its /48.
  const authLimit = [
    rateLimit(limitOptions({ perMinute: opts.authPerMinute ?? AUTH_PER_MINUTE, key: byIp })),
    rateLimit(limitOptions({ perMinute: opts.authNetworkPerMinute ?? AUTH_NETWORK_PER_MINUTE, key: byNetwork })),
  ];
  app.post("/v1/auth/challenge", ...authLimit, (req, res) => {
    res.json(auth.challenge((req.body as { publicKey?: unknown } | undefined)?.publicKey as string, clientIp(req)));
  });
  app.post("/v1/auth/verify", ...authLimit, (req, res) => {
    const body = (req.body ?? {}) as { publicKey?: unknown; nonce?: unknown; signature?: unknown };
    res.json(auth.verify({ publicKey: body.publicKey as string, nonce: body.nonce as string, signature: body.signature as string }));
  });
  // Every session lookup sits behind a per-IP limit.
  const sessionLimit = rateLimit(limitOptions({ perMinute: opts.sessionPerMinute ?? 120, key: byIp }));
  app.get("/v1/me", sessionLimit, auth.requireSession(), (req, res) => {
    const info = req.cloud!;
    res.json({
      accountId: info.accountId,
      publicKey: info.publicKey,
      accountHash: accountHashOf(info.publicKey),
      admin: config.adminPublicKeys.includes(info.publicKey),
      sessionCreatedAt: info.sessionCreatedAt,
      network: config.network,
    });
  });
  app.post("/v1/auth/logout", sessionLimit, auth.requireSession(), (req, res) => {
    const token = /^Bearer (.+)$/.exec(req.get("authorization") ?? "")?.[1];
    if (token) auth.logout(token);
    res.json({ ok: true });
  });

  const modules = opts.modules ?? [billingModule, hostedModule, teamsModule, supportModule];
  for (const mod of modules) app.use(mod.routes(ctx));

  app.use((_req, res) => sendError(res, 404, "not_found", "not found"));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err instanceof CloudHttpError) return sendError(res, err.status, err.code, err.message);
    const type = typeof err === "object" && err !== null ? (err as { type?: unknown }).type : undefined;
    if (type === "entity.parse.failed") return sendError(res, 400, "bad_json", "invalid JSON body");
    if (type === "entity.too.large") return sendError(res, 413, "too_large", "request body too large");
    cloudLog.error(`unhandled error: ${logSafe(err)}`);
    sendError(res, 500, "internal", "internal error");
  });

  const started: Array<{ close(): Promise<void> }> = [];
  let server: Server | undefined;
  const closeAll = async () => {
    if (server) {
      const s = server;
      server = undefined;
      await new Promise<void>(resolve => {
        s.close(() => resolve());
        s.closeIdleConnections();
      });
    }
    for (const handle of started.splice(0).reverse()) {
      await handle.close().catch(err => cloudLog.error(`module close failed: ${logSafe(err)}`));
    }
    auth.close();
    db.close();
  };

  try {
    for (const mod of modules) if (mod.start) started.push(await mod.start(ctx));
    server = await new Promise<Server>((resolve, reject) => {
      const s = createServer(app);
      // Slow clients cannot hold connections open: the whole request must arrive in 30 s.
      s.requestTimeout = 30_000;
      s.headersTimeout = 15_000;
      s.maxConnections = 2000;
      s.once("error", reject);
      s.listen(config.listen.port, config.listen.host, () => {
        s.off("error", reject);
        resolve(s);
      });
    });
  } catch (err) {
    await closeAll();
    throw err;
  }
  const port = (server.address() as AddressInfo).port;
  const host = config.listen.host.includes(":") ? `[${config.listen.host}]` : config.listen.host;
  let closing: Promise<void> | undefined;
  return {
    port,
    url: `http://${host}:${port}`,
    ctx,
    close: () => (closing ??= closeAll()),
  };
}
