import { randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { createUpstreamTransport, listAllTools } from "@cascet/gateway";
import { OFFICIAL_WCSPR_PACKAGES, resolveEnvTemplate } from "@cascet/core";
import { Router, type Request, type RequestHandler, type Response } from "express";
import { TESTNET } from "../config.js";
import { CloudHttpError, logSafe, type CloudContext, type CloudModule } from "../context.js";
import { loadKek } from "../kek.js";
import { nanoToUsd } from "../money.js";
import { createProxyHandler } from "../proxy.js";
import { byIp, rateLimit } from "../rate-limit.js";
import { compileTenantConfig, specOf, type GatewayRow } from "./compile.js";
import { feePerCallNano } from "./meter.js";
import { assertHostedAvailable, checkHeaders, checkName, checkPayTo, checkSlug, checkTools, checkUpstreamUrl } from "./policy.js";
import { createSecrets, SecretError, type Secrets } from "./secrets.js";
import { createGuardedFetch, isSsrfRefusal, type GuardedFetch } from "./ssrf.js";
import { createTenantManager, type TenantManager } from "./tenants.js";

/**
 * Hosted gateways (plan 1) and the usage meter (plan 4), design §5 hosted rows
 * and §7. Testnet only: every route refuses on mainnet.
 */

export const PROXY_MAX_BODY = 1024 * 1024;
export const PROXY_TIMEOUT_MS = 200_000;
export const PROBE_TIMEOUT_MS = 15_000;
/** Non-deleted gateways one account may hold (drafts included). */
export const MAX_GATEWAYS_HELD = 5;
const PROXIED = /^\/(mcp|pricing|health|\.well-known\/x402\.json|tools\/[A-Za-z0-9_.-]{1,128})$/;

export interface Hosted {
  secrets(): Secrets;
  guarded: GuardedFetch;
  tenants: TenantManager;
}

const states = new WeakMap<CloudContext, Hosted>();

/** The hosted state of a running cloud (tests and other modules). */
export function hostedOf(ctx: CloudContext): Hosted {
  let h = states.get(ctx);
  if (!h) {
    let secrets: Secrets | undefined;
    // The KEK is read on first use; the context does not carry env, so it comes from process.env.
    const secretsOf = () => (secrets ??= createSecrets(ctx.db, () => loadKek(process.env)));
    const guarded = createGuardedFetch({ blockedIps: ctx.config.hosted.blockedIps, allowLoopback: ctx.flags.devLoopback });
    h = { secrets: secretsOf, guarded, tenants: createTenantManager(ctx, { secrets: secretsOf, guarded }) };
    states.set(ctx, h);
  }
  return h;
}

const wrap =
  (fn: (req: Request, res: Response) => unknown | Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve()
      .then(() => fn(req, res))
      .catch(next);
  };

function newGatewayId(): string {
  return `gw_${randomBytes(8).toString("hex")}`;
}

function publicView(ctx: CloudContext, h: Hosted, gw: GatewayRow) {
  const spec = specOf(gw);
  return {
    id: gw.id,
    slug: gw.slug,
    name: gw.name,
    network: gw.network,
    status: gw.status,
    upstreamUrl: gw.upstream_url,
    headers: spec.headers,
    payTo: gw.pay_to,
    tools: spec.tools,
    freeTools: spec.freeTools,
    secrets: gw.status === "deleted" ? [] : safeSecretList(h, gw.id),
    running: h.tenants.isRunning(gw.id),
    lastError: gw.last_error,
    approved: gw.approved_by !== null,
    mcpUrl: `${ctx.config.publicOrigin}/g/${gw.slug}/mcp`,
    asset: OFFICIAL_WCSPR_PACKAGES[TESTNET],
    createdAt: gw.created_at,
    updatedAt: gw.updated_at,
  };
}

function safeSecretList(h: Hosted, gatewayId: string) {
  try {
    return h.secrets().list(gatewayId);
  } catch {
    return [];
  }
}

function secretsOrFail(h: Hosted): Secrets {
  try {
    return h.secrets();
  } catch (err) {
    throw new CloudHttpError(503, "no_kek", `secrets are not available on this server: ${logSafe(err, 120)}`);
  }
}

async function probeUpstream(ctx: CloudContext, h: Hosted, gw: GatewayRow): Promise<Array<{ name: string; description?: string }>> {
  const spec = specOf(gw);
  const env = Object.keys(spec.headers).length > 0 ? secretsOrFail(h).decryptAll(gw.id) : {};
  const headers: Record<string, string> = {};
  for (const [name, template] of Object.entries(spec.headers)) headers[name] = resolveEnvTemplate(template, `header ${name}`, env);
  const client = new Client({ name: "cascet-cloud-probe", version: "0.0.0" });
  const deadline = AbortSignal.timeout(PROBE_TIMEOUT_MS);
  try {
    await Promise.race([
      client.connect(createUpstreamTransport({ type: "http", url: spec.upstreamUrl, headers }, { fetch: h.guarded.fetch })),
      new Promise((_, reject) => deadline.addEventListener("abort", () => reject(new Error("timed out")))),
    ]);
    const tools = await listAllTools(client, PROBE_TIMEOUT_MS);
    return tools.map(t => (t.description ? { name: t.name, description: t.description.slice(0, 300) } : { name: t.name }));
  } catch (err) {
    const reason = isSsrfRefusal(err) ? "the upstream resolves to a non-public address" : logSafe(err, 200);
    throw new CloudHttpError(502, "probe_failed", `could not list the upstream's tools: ${reason}`);
  } finally {
    await client.close().catch(() => undefined);
  }
}

function routes(ctx: CloudContext): Router {
  const router = Router();
  const h = hostedOf(ctx);
  const sql = ctx.db.sql;
  const nowIso = () => ctx.now().toISOString();

  const available: RequestHandler = (_req, _res, next) => {
    assertHostedAvailable(ctx.config);
    next();
  };
  const session = ctx.auth.requireSession();
  const apiLimit = rateLimit({ perMinute: 120, key: byIp });

  const owned = (req: Request): GatewayRow => {
    const gw = sql.prepare("SELECT * FROM gateways WHERE id = ?").get(String(req.params.id)) as GatewayRow | undefined;
    if (!gw || gw.account_id !== req.cloud!.accountId || gw.status === "deleted") throw new CloudHttpError(404, "not_found", "no such gateway");
    return gw;
  };
  const reread = (id: string) => sql.prepare("SELECT * FROM gateways WHERE id = ?").get(id) as unknown as GatewayRow;
  const touch = (id: string, set: string, ...values: Array<string | null>) =>
    sql.prepare(`UPDATE gateways SET ${set}, updated_at = ? WHERE id = ?`).run(...values, nowIso(), id);
  const reloadIfRunning = async (gw: GatewayRow) => {
    if (gw.status === "active" || gw.status === "paused") await h.tenants.reload(gw.id).catch(() => undefined);
  };

  // Middlewares per route, never router.use: other modules' /v1 routes pass through this router.
  const guard = [available, apiLimit, session];
  const api = {
    get: (path: string, handler: RequestHandler) => router.get(`/v1${path}`, ...guard, handler),
    post: (path: string, handler: RequestHandler) => router.post(`/v1${path}`, ...guard, handler),
    put: (path: string, handler: RequestHandler) => router.put(`/v1${path}`, ...guard, handler),
    delete: (path: string, handler: RequestHandler) => router.delete(`/v1${path}`, ...guard, handler),
  };

  api.post(
    "/gateways",
    wrap((req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      for (const key of Object.keys(body)) {
        if (!["slug", "name", "upstreamUrl", "payTo"].includes(key)) throw new CloudHttpError(400, "invalid", `"${key.slice(0, 40)}" cannot be set`);
      }
      const slug = checkSlug(body.slug);
      const name = checkName(body.name);
      const upstreamUrl = checkUpstreamUrl(body.upstreamUrl, ctx.config, ctx.flags);
      const payTo = checkPayTo(body.payTo, ctx.config);
      const accountId = req.cloud!.accountId;
      const id = newGatewayId();
      ctx.db.tx(() => {
        const held = sql.prepare("SELECT COUNT(*) AS n FROM gateways WHERE account_id = ? AND status != 'deleted'").get(accountId) as { n: number };
        if (Number(held.n) >= MAX_GATEWAYS_HELD) throw new CloudHttpError(409, "too_many", `at most ${MAX_GATEWAYS_HELD} gateways per account`);
        if (sql.prepare("SELECT id FROM gateways WHERE slug = ?").get(slug)) throw new CloudHttpError(409, "slug_taken", "this slug is taken");
        if (sql.prepare("SELECT id FROM gateways WHERE pay_to = ?").get(payTo)) {
          throw new CloudHttpError(409, "payto_taken", "this payTo already belongs to a hosted gateway; each gateway needs its own account");
        }
        const at = nowIso();
        sql
          .prepare(
            `INSERT INTO gateways(id, account_id, slug, name, network, upstream_url, pay_to, status, created_at, updated_at)
             VALUES (?,?,?,?,?,?,?,'draft',?,?)`,
          )
          .run(id, accountId, slug, name, ctx.config.network, upstreamUrl, payTo, at, at);
      });
      ctx.audit(accountId, "gateway.create", id, { slug });
      res.status(201).json(publicView(ctx, h, reread(id)));
    }),
  );

  api.get(
    "/gateways",
    wrap((req, res) => {
      const rows = sql
        .prepare("SELECT * FROM gateways WHERE account_id = ? AND status != 'deleted' ORDER BY created_at")
        .all(req.cloud!.accountId) as unknown as GatewayRow[];
      res.json({ gateways: rows.map(gw => publicView(ctx, h, gw)) });
    }),
  );

  api.get(
    "/gateways/:id",
    wrap((req, res) => {
      res.json(publicView(ctx, h, owned(req)));
    }),
  );

  api.post(
    "/gateways/:id/probe",
    wrap(async (req, res) => {
      const gw = owned(req);
      const tools = await probeUpstream(ctx, h, gw);
      touch(gw.id, "last_error = ?", null);
      res.json({ tools });
    }),
  );

  api.put(
    "/gateways/:id/tools",
    wrap(async (req, res) => {
      const gw = owned(req);
      const table = checkTools(req.body);
      compileTenantConfig({ ...specOf(gw), ...table }, ctx.config);
      touch(gw.id, "tools_json = ?, free_tools_json = ?", JSON.stringify(table.tools), JSON.stringify(table.freeTools));
      ctx.audit(req.cloud!.accountId, "gateway.tools", gw.id);
      await reloadIfRunning(gw);
      res.json(publicView(ctx, h, reread(gw.id)));
    }),
  );

  api.put(
    "/gateways/:id/headers",
    wrap(async (req, res) => {
      const gw = owned(req);
      const headers = checkHeaders(req.body, secretsOrFail(h).names(gw.id));
      try {
        compileTenantConfig({ ...specOf(gw), headers }, ctx.config);
      } catch (err) {
        throw new CloudHttpError(400, "invalid", `headers refused: ${logSafe(err, 200)}`);
      }
      touch(gw.id, "upstream_headers_json = ?", JSON.stringify(headers));
      ctx.audit(req.cloud!.accountId, "gateway.headers", gw.id, { names: Object.keys(headers) });
      await reloadIfRunning(gw);
      res.json(publicView(ctx, h, reread(gw.id)));
    }),
  );

  api.put(
    "/gateways/:id/secrets/:name",
    wrap(async (req, res) => {
      const gw = owned(req);
      const value = (req.body as { value?: unknown } | undefined)?.value;
      let meta;
      try {
        meta = secretsOrFail(h).set(gw.id, String(req.params.name), value as string);
      } catch (err) {
        if (err instanceof SecretError) throw new CloudHttpError(400, "invalid", err.message);
        throw err;
      }
      ctx.audit(req.cloud!.accountId, "gateway.secret.set", gw.id, { name: meta.name, fingerprint: meta.fingerprint });
      await reloadIfRunning(gw);
      res.json(meta);
    }),
  );

  api.delete(
    "/gateways/:id/secrets/:name",
    wrap(async (req, res) => {
      const gw = owned(req);
      const name = String(req.params.name);
      const users = Object.entries(specOf(gw).headers).filter(([, t]) => t.includes(`\${${name}}`));
      if (users.length > 0) throw new CloudHttpError(409, "in_use", `header ${users[0]![0]} uses this secret; change the header first`);
      if (!secretsOrFail(h).delete(gw.id, name)) throw new CloudHttpError(404, "not_found", "no such secret");
      ctx.audit(req.cloud!.accountId, "gateway.secret.delete", gw.id, { name });
      await reloadIfRunning(gw);
      res.json({ ok: true });
    }),
  );

  api.post(
    "/gateways/:id/activate",
    wrap(async (req, res) => {
      const gw = owned(req);
      const accountId = req.cloud!.accountId;
      if (gw.status === "draft" || gw.approved_by === null) {
        throw new CloudHttpError(409, "not_approved", "this gateway waits for CasCet's approval (beta vetting)");
      }
      if (gw.status === "active") return res.json(activation(ctx, h, gw));
      const ent = ctx.ledger.entitlementState(accountId, "hosted_gateway", ctx.now());
      if (!["active", "pilot", "grace"].includes(ent.state)) {
        throw new CloudHttpError(403, "no_plan", `your hosted gateway plan is ${ent.state}: buy or renew it before activating`);
      }
      const own = sql.prepare("SELECT COUNT(*) AS n FROM gateways WHERE account_id = ? AND status = 'active'").get(accountId) as { n: number };
      if (Number(own.n) >= ctx.config.hosted.maxGatewaysPerAccount) {
        throw new CloudHttpError(409, "account_cap", `your plan allows ${ctx.config.hosted.maxGatewaysPerAccount} active gateway(s)`);
      }
      const all = sql.prepare("SELECT COUNT(*) AS n FROM gateways WHERE status = 'active'").get() as { n: number };
      if (Number(all.n) >= ctx.config.hosted.maxTenants) throw new CloudHttpError(503, "full", "no hosting capacity right now; try again later");
      const before = gw.status;
      touch(gw.id, "status = 'active'");
      h.tenants.invalidate(gw.id);
      try {
        await h.tenants.start(gw.id);
      } catch (err) {
        touch(gw.id, "status = ?", before);
        h.tenants.invalidate(gw.id);
        throw new CloudHttpError(502, "start_failed", `the gateway did not start: ${isSsrfRefusal(err) ? "the upstream resolves to a non-public address" : logSafe(err, 200)}`);
      }
      ctx.audit(accountId, "gateway.activate", gw.id);
      res.json(activation(ctx, h, reread(gw.id)));
    }),
  );

  api.post(
    "/gateways/:id/pause",
    wrap(async (req, res) => {
      const gw = owned(req);
      if (gw.status !== "active") throw new CloudHttpError(409, "not_active", `the gateway is ${gw.status}`);
      touch(gw.id, "status = 'paused'");
      h.tenants.invalidate(gw.id);
      ctx.audit(req.cloud!.accountId, "gateway.pause", gw.id);
      res.json(publicView(ctx, h, reread(gw.id)));
    }),
  );

  api.delete(
    "/gateways/:id",
    wrap(async (req, res) => {
      const gw = owned(req);
      await h.tenants.stop(gw.id);
      ctx.db.tx(() => {
        // Free the slug and payTo for reuse; the receipts and usage rows stay.
        touch(gw.id, "status = 'deleted', slug = ?, pay_to = ?", `deleted-${gw.id}`, `deleted:${gw.id}:${gw.pay_to}`);
        // Crypto-shred: the wrapped DEK goes with the rows (secure_delete on).
        h.secrets().shred(gw.id);
      });
      h.tenants.invalidate(gw.id);
      ctx.audit(req.cloud!.accountId, "gateway.delete", gw.id, { slug: gw.slug });
      res.json({ ok: true });
    }),
  );

  api.get(
    "/gateways/:id/usage",
    wrap((req, res) => {
      const gw = owned(req);
      const to = typeof req.query.to === "string" && Number.isFinite(Date.parse(req.query.to)) ? new Date(req.query.to) : ctx.now();
      const from =
        typeof req.query.from === "string" && Number.isFinite(Date.parse(req.query.from))
          ? new Date(req.query.from)
          : new Date(to.getTime() - 30 * 86_400_000);
      const days = sql
        .prepare(
          `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS calls, SUM(usd_nano) AS usd_nano, SUM(fee_nano) AS fee_nano
           FROM usage_events WHERE gateway_id = ? AND status = 'settled' AND created_at >= ? AND created_at <= ?
           GROUP BY day ORDER BY day`,
        )
        .all(gw.id, from.toISOString(), to.toISOString()) as Array<{ day: string; calls: number; usd_nano: number | bigint; fee_nano: number | bigint }>;
      let calls = 0;
      let usd = 0n;
      let fee = 0n;
      const out = days.map(d => {
        calls += Number(d.calls);
        usd += BigInt(d.usd_nano ?? 0);
        fee += BigInt(d.fee_nano ?? 0);
        return { day: d.day, settledCalls: Number(d.calls), salesUsd: nanoToUsd(BigInt(d.usd_nano ?? 0)), feeUsd: nanoToUsd(BigInt(d.fee_nano ?? 0)) };
      });
      res.json({
        gatewayId: gw.id,
        from: from.toISOString(),
        to: to.toISOString(),
        days: out,
        totals: { settledCalls: calls, salesUsd: nanoToUsd(usd), feeUsd: nanoToUsd(fee) },
        usageFee: { live: ctx.flags.usageFeeLive, perCallUsd: nanoToUsd(feePerCallNano(ctx)) },
        creditUsd: nanoToUsd(ctx.ledger.creditBalanceNano(gw.account_id)),
      });
    }),
  );

  router.post(
    "/v1/admin/gateways/:id/approve",
    available,
    apiLimit,
    ctx.auth.requireAdmin(),
    wrap((req, res) => {
      const gw = sql.prepare("SELECT * FROM gateways WHERE id = ?").get(String(req.params.id)) as GatewayRow | undefined;
      if (!gw || gw.status === "deleted") throw new CloudHttpError(404, "not_found", "no such gateway");
      if (gw.status === "draft") touch(gw.id, "status = 'approved', approved_by = ?", req.cloud!.publicKey);
      else touch(gw.id, "approved_by = ?", req.cloud!.publicKey);
      ctx.audit(req.cloud!.publicKey, "admin.gateway.approve", gw.id, { slug: gw.slug, payTo: gw.pay_to });
      res.json(publicView(ctx, h, reread(gw.id)));
    }),
  );

  const proxy = createProxyHandler({
    maxBodyBytes: PROXY_MAX_BODY,
    timeoutMs: PROXY_TIMEOUT_MS,
    resolve: req => {
      const m = /^\/g\/([a-z0-9][a-z0-9-]{2,39})(\/[^?]*)(\?.*)?$/.exec(req.originalUrl);
      if (!m || !PROXIED.test(m[2]!)) return undefined;
      const port = h.tenants.portOf(m[1]!);
      return port === undefined ? undefined : { port, path: m[2]! + (m[3] ?? "") };
    },
  });
  const proxyLimit = rateLimit({ perMinute: 300, key: byIp });
  router.all(/^\/g\/.*/, available, proxyLimit, (req, res) => proxy(req, res));
  return router;
}

function activation(ctx: CloudContext, h: Hosted, gw: GatewayRow) {
  const mcpUrl = `${ctx.config.publicOrigin}/g/${gw.slug}/mcp`;
  const asset = OFFICIAL_WCSPR_PACKAGES[TESTNET]!;
  return {
    ...publicView(ctx, h, gw),
    connect: {
      mcpUrl,
      payTo: gw.pay_to,
      asset,
      command: `CASCET_ALLOWED_PAYTO=${gw.pay_to} CASCET_ALLOWED_ASSETS=${asset} cascet connect ${mcpUrl}`,
    },
  };
}

export const module: CloudModule = {
  routes,
  async start(ctx) {
    if (ctx.config.network !== TESTNET || !ctx.config.hosted.enabled) return { close: async () => undefined };
    const h = hostedOf(ctx);
    await h.tenants.startAll();
    return {
      close: async () => {
        await h.tenants.close();
        await h.guarded.close().catch(() => undefined);
      },
    };
  },
};

/** Kept for callers of the wave0 stub. */
export function notBuilt(): never {
  throw new Error("hosted: use module");
}
