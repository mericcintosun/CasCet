import { join } from "node:path";
import { startGateway, type AdmissionDecision, type RunningGateway } from "@cascet/gateway";
import type { CloudContext } from "../context.js";
import { logSafe } from "../context.js";
import { rateFresh } from "../catalog.js";
import type { EntitlementState } from "../ledger.js";
import { compileTenantConfig, platformEnv, specOf, type GatewayRow } from "./compile.js";
import { createMeter, feePerCallNano, replayReceipts, settledCountSince } from "./meter.js";
import type { Secrets } from "./secrets.js";
import { upstreamFailure, type GuardedFetch } from "./ssrf.js";

/**
 * The tenant manager (design §7.3, §7.6): one startGateway per active or
 * seller-paused hosted gateway on <hosted.tenantHost>:0, reached through the proxy at
 * /g/<slug>. Admission runs before any 402, so a gateway whose seller has no
 * active plan never asks a buyer to sign anything.
 */

export const TENANT_START_TIMEOUT_MS = 20_000;
export const DEAD_RETRY_MS = 5 * 60_000;
export const ENTITLEMENT_CACHE_MS = 30_000;

export const PAUSED_PLAN_MESSAGE =
  "This tool is paused: the seller's CasCet hosting plan is not active. Nothing was charged, and nothing was asked for.";
export const PAUSED_GATEWAY_MESSAGE = "This gateway is paused by its seller. Nothing was charged, and nothing was asked for.";
export const DAILY_CAP_MESSAGE = "This gateway reached its paid-call limit for today. Nothing was charged; try again tomorrow.";
export const FREE_RATE_MESSAGE = "Too many free calls to this gateway; try again in a minute.";
export const RATE_STALE_MESSAGE = "The WCSPR/USD rate is out of date; nothing was charged. Try again later.";

interface Running {
  gateway: RunningGateway;
  slug: string;
}

interface CachedState {
  at: number;
  status: GatewayRow["status"];
  entitlement: EntitlementState;
  creditNano: bigint;
}

export interface TenantManager {
  /** Port of the running tenant with this slug. */
  portOf(slug: string): number | undefined;
  isRunning(gatewayId: string): boolean;
  /** Start (or restart) one tenant; throws with a short reason when it cannot start. */
  start(gatewayId: string): Promise<void>;
  stop(gatewayId: string): Promise<void>;
  reload(gatewayId: string): Promise<void>;
  /** Forget the cached entitlement of a gateway (after a status change). */
  invalidate(gatewayId: string): void;
  admission(gatewayId: string): (c: { tool: string; kind: "free" | "paid" }) => AdmissionDecision;
  startAll(): Promise<void>;
  close(): Promise<void>;
}

export function createTenantManager(ctx: CloudContext, deps: { secrets: () => Secrets; guarded: GuardedFetch }): TenantManager {
  const running = new Map<string, Running>();
  const dead = new Set<string>();
  const cache = new Map<string, CachedState>();
  const freeWindows = new Map<string, { start: number; count: number }>();
  const starting = new Map<string, Promise<void>>();
  let closed = false;

  const row = (id: string) => ctx.db.sql.prepare("SELECT * FROM gateways WHERE id = ?").get(id) as GatewayRow | undefined;
  const setError = (id: string, message: string | null) =>
    ctx.db.sql.prepare("UPDATE gateways SET last_error = ?, updated_at = ? WHERE id = ?").run(message, ctx.now().toISOString(), id);

  function state(gatewayId: string): CachedState | undefined {
    const nowMs = ctx.now().getTime();
    const cached = cache.get(gatewayId);
    if (cached && nowMs - cached.at < ENTITLEMENT_CACHE_MS && nowMs >= cached.at) return cached;
    const gw = row(gatewayId);
    if (!gw) return undefined;
    const fresh: CachedState = {
      at: nowMs,
      status: gw.status,
      entitlement: ctx.ledger.entitlementState(gw.account_id, "hosted_gateway", ctx.now()).state,
      creditNano: ctx.ledger.creditBalanceNano(gw.account_id),
    };
    cache.set(gatewayId, fresh);
    return fresh;
  }

  function freeAllowed(gatewayId: string): boolean {
    const limit = ctx.config.hosted.freeCallsPerMinute;
    const nowMs = ctx.now().getTime();
    let w = freeWindows.get(gatewayId);
    if (!w || nowMs - w.start >= 60_000 || nowMs < w.start) {
      w = { start: nowMs, count: 0 };
      freeWindows.set(gatewayId, w);
    }
    w.count++;
    return w.count <= limit;
  }

  function admission(gatewayId: string) {
    return ({ kind }: { tool: string; kind: "free" | "paid" }): AdmissionDecision => {
      const s = state(gatewayId);
      if (!s || s.status === "deleted") return { ok: false, httpStatus: 503, message: PAUSED_GATEWAY_MESSAGE, status: "gone" };
      if (s.status === "paused") return { ok: false, httpStatus: 503, message: PAUSED_GATEWAY_MESSAGE, status: "gateway_paused" };
      const live = s.entitlement === "active" || s.entitlement === "pilot" || s.entitlement === "grace";
      if (s.entitlement === "suspended" || s.entitlement === "none") {
        return { ok: false, httpStatus: 503, message: PAUSED_PLAN_MESSAGE, status: s.entitlement };
      }
      if (kind === "free") {
        return freeAllowed(gatewayId) ? { ok: true } : { ok: false, httpStatus: 429, message: FREE_RATE_MESSAGE, retryAfterS: 60, status: "rate_limited" };
      }
      if (!live) return { ok: false, httpStatus: 503, message: PAUSED_PLAN_MESSAGE, status: s.entitlement };
      // A stale rate would turn the seller's USD prices into the wrong token amounts.
      if (!rateFresh(ctx.config, "wcspr", ctx.now())) {
        return { ok: false, httpStatus: 503, message: RATE_STALE_MESSAGE, retryAfterS: 3600, status: "rate_stale" };
      }
      const fee = feePerCallNano(ctx);
      if (fee > 0n && s.creditNano < fee) return { ok: false, httpStatus: 503, message: PAUSED_PLAN_MESSAGE, status: "no_credit" };
      const dayStart = new Date(ctx.now());
      dayStart.setUTCHours(0, 0, 0, 0);
      if (settledCountSince(ctx, gatewayId, dayStart.toISOString()) >= ctx.config.hosted.maxPaidCallsPerDay) {
        return { ok: false, httpStatus: 429, message: DAILY_CAP_MESSAGE, retryAfterS: 3600, status: "daily_cap" };
      }
      return { ok: true };
    };
  }

  async function startNow(gatewayId: string): Promise<void> {
    const gw = row(gatewayId);
    if (!gw) throw new Error("no such gateway");
    if (gw.status !== "active" && gw.status !== "paused") throw new Error(`gateway is ${gw.status}`);
    await stopNow(gatewayId);
    const config = compileTenantConfig(specOf(gw), ctx.config);
    const receiptsPath = join(ctx.config.dataDir, "tenants", gw.id, "receipts.jsonl");
    replayReceipts(ctx, gw.id, gw.account_id, receiptsPath);
    const meter = createMeter(ctx, gw.id, gw.account_id);
    const env = { ...deps.secrets().decryptAll(gw.id), ...platformEnv(ctx.config) };
    const pending = startGateway(config, {
      env,
      receiptsPath,
      basePath: `/g/${gw.slug}`,
      upstreamFetch: deps.guarded.fetch,
      admission: admission(gw.id),
      onReceipt: receipt => {
        meter(receipt);
        // The credit may have changed: the next admission reads it again.
        cache.delete(gw.id);
      },
      onFatal: err => {
        ctx.log.error(`[g:${gw.slug}] upstream gone: ${logSafe(err)}; retrying every ${DEAD_RETRY_MS / 60_000} min`);
        const r = running.get(gw.id);
        running.delete(gw.id);
        dead.add(gw.id);
        setError(gw.id, `upstream gone: ${upstreamFailure(err)}`);
        void r?.gateway.close().catch(() => undefined);
      },
    });
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`did not start within ${TENANT_START_TIMEOUT_MS / 1000} s`)), TENANT_START_TIMEOUT_MS);
    });
    let gateway: RunningGateway;
    try {
      gateway = await Promise.race([pending, timeout]);
    } catch (err) {
      // A start that finishes after the timeout is closed at once.
      void pending.then(g => g.close()).catch(() => undefined);
      throw err;
    } finally {
      clearTimeout(timer);
    }
    if (closed) {
      await gateway.close();
      return;
    }
    running.set(gw.id, { gateway, slug: gw.slug });
    dead.delete(gw.id);
    setError(gw.id, null);
    ctx.log.info(`[g:${gw.slug}] tenant started`);
  }

  async function stopNow(gatewayId: string): Promise<void> {
    const r = running.get(gatewayId);
    running.delete(gatewayId);
    dead.delete(gatewayId);
    if (r) await r.gateway.close();
  }

  /** Serialize starts and stops per gateway. */
  function serial(gatewayId: string, fn: () => Promise<void>): Promise<void> {
    const prev = starting.get(gatewayId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    starting.set(gatewayId, next);
    void next.finally(() => {
      if (starting.get(gatewayId) === next) starting.delete(gatewayId);
    }).catch(() => undefined);
    return next;
  }

  async function tryStart(gatewayId: string): Promise<void> {
    try {
      await serial(gatewayId, () => startNow(gatewayId));
    } catch (err) {
      dead.add(gatewayId);
      setError(gatewayId, upstreamFailure(err));
      const gw = row(gatewayId);
      ctx.log.warn(`[g:${gw?.slug ?? gatewayId}] not started: ${logSafe(err)}; retrying every ${DEAD_RETRY_MS / 60_000} min`);
    }
  }

  let retryTimer: NodeJS.Timeout | undefined;

  return {
    portOf(slug) {
      for (const r of running.values()) if (r.slug === slug) return r.gateway.port;
      return undefined;
    },
    isRunning: id => running.has(id),
    start: id =>
      serial(id, async () => {
        try {
          await startNow(id);
        } catch (err) {
          setError(id, upstreamFailure(err));
          throw err;
        }
      }),
    stop: id => serial(id, () => stopNow(id)),
    reload: id => serial(id, () => startNow(id)),
    invalidate: id => void cache.delete(id),
    admission,
    async startAll() {
      retryTimer ??= setInterval(() => {
        for (const id of [...dead]) void tryStart(id);
      }, DEAD_RETRY_MS);
      retryTimer.unref();
      const ids = (ctx.db.sql.prepare("SELECT id FROM gateways WHERE status IN ('active','paused')").all() as Array<{ id: string }>).map(r => r.id);
      await Promise.all(ids.map(id => tryStart(id)));
    },
    async close() {
      closed = true;
      clearInterval(retryTimer);
      await Promise.all([...starting.values()].map(p => p.catch(() => undefined)));
      await Promise.all([...running.keys()].map(id => stopNow(id).catch(() => undefined)));
    },
  };
}
