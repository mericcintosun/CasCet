import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { accountHashFromPublicKey } from "../account-hash.js";
import { grantText, publicKeyFromPem, verifyCasperText, type CloudKeyAlgorithm, type GrantV1, type TeamPolicyV1 } from "../cloud-protocol.js";
import type { PaymentInfo, TeamGateDecision, TeamGateLike, TeamGateRequest } from "../paying-fetch.js";
import { ensurePrivateDir, TeamLedger, withFileLock, writeFileAtomic } from "./ledger.js";
import { PANEL_FAST_TIMEOUT_MS, PanelClient, panelErrorMessage, PanelUnavailableError } from "./panel-client.js";
import { acceptPolicy, effectiveLimits, type LocalLimits, type SignedTeamPolicy } from "./policy.js";

/**
 * The buyer-side team gate (design §8.2): `cascet connect` asks it before
 * signing each payment, after the local CASCET_* limits passed. It enforces
 * the team policy signed by a team admin (stricter only, fail closed), the
 * per-agent day and month caps in a local ledger, and deferred approvals, and
 * reports each signed payment to the team panel in the background.
 */

export interface TeamGateOptions {
  /** Panel base URL (CASCET_TEAM_URL). */
  url: string;
  team: string;
  /** Admin public keys pinned by the buyer (CASCET_TEAM_KEYS). */
  pinnedKeys: readonly string[];
  /** State directory (CASCET_TEAM_DIR, default ~/.cascet/team). */
  dir: string;
  /** The agent key (CASCET_KEY_PATH); read on first use. */
  keyPath: string;
  keyAlgorithm: CloudKeyAlgorithm;
  /** The buyer's mandatory local limits; the team can only make them stricter. */
  local?: LocalLimits;
  /** Lowest policy version to accept, even with an empty cache (CASCET_TEAM_MIN_VERSION): blocks a rollback on a fresh install. */
  minVersion?: number;
  /** Only pinned keys may sign a policy; admins listed in an earlier policy may not (CASCET_TEAM_STRICT=1). */
  strict?: boolean;
  log?: (message: string) => void;
  /** For tests. */
  now?: () => Date;
  fetch?: typeof fetch;
}

export interface TeamGateStatus {
  team: string;
  agentKey: string;
  accountHash: string;
  policyVersion?: number;
  expiresAt?: string;
  statusAgeSeconds?: number;
  state?: string;
  frozen?: boolean;
  /** Why a payment would be refused right now, if it would. */
  unavailable?: string;
  totals: Array<{ network: string; asset: string; day: string; dayCap?: string; month: string; monthCap?: string }>;
  queuedReports: number;
}

export interface TeamGate extends TeamGateLike {
  readonly agentKey: string;
  /** Fetch the policy and status now. */
  refresh(): Promise<void>;
  status(): Promise<TeamGateStatus>;
  /** Upload queued reports now. */
  flushReports(): Promise<void>;
  close(): void;
}

interface CacheFile {
  v: 1;
  /** Accepted signed policies since the last one signed by a pinned key (that one first). */
  chain: SignedTeamPolicy[];
  highestVersion: number;
  status?: PanelStatus;
  /** Local time (ms) of the last accepted status. */
  fetchedAt?: number;
}

interface PanelStatus {
  state: string;
  frozen: boolean;
}

interface CachedGrant {
  grant: GrantV1;
  usesLeft: number;
}

const NOTHING_PAID = "nothing was paid";
const DEFAULT_STATUS_MAX_AGE_S = 300;
const REPORT_BATCH = 50;
const MAX_BACKOFF_MS = 5 * 60_000;

function unavailable(why: string): { ok: false; reason: string } {
  return { ok: false, reason: `team rules unavailable (${why}); ${NOTHING_PAID}` };
}

function refuse(why: string): { ok: false; reason: string } {
  return { ok: false, reason: `${why}; ${NOTHING_PAID}` };
}

function short(hex: string): string {
  return hex.length > 14 ? `${hex.slice(0, 12)}…` : hex;
}

/** Create the team gate. It reads no file and makes no request until it is first used. */
export function createTeamGate(opts: TeamGateOptions): TeamGate {
  const log = opts.log ?? ((message: string) => console.error(message));
  const now = opts.now ?? (() => new Date());
  const team = opts.team;
  const cachePath = join(opts.dir, `${team}.json`);
  const journalPath = join(opts.dir, `journal-${team}.jsonl`);
  const journalLock = `${journalPath}.lock`;

  let pem: string | undefined;
  const readPem = (): string => (pem ??= readFileSync(opts.keyPath, "utf8"));
  let agentKeyValue: string | undefined;
  const agentKey = (): string => (agentKeyValue ??= publicKeyFromPem(readPem(), opts.keyAlgorithm));
  let ledgerValue: TeamLedger | undefined;
  const ledger = (): TeamLedger => (ledgerValue ??= new TeamLedger(opts.dir, accountHashFromPublicKey(agentKey()), now));

  const panel = new PanelClient({ url: opts.url, team, pem: readPem, algorithm: opts.keyAlgorithm, ...(opts.fetch ? { fetch: opts.fetch } : {}) });
  const origin = panel.origin;

  let started = false;
  let closed = false;
  const floorVersion = Math.max(opts.minVersion ?? 0, 0);
  let cache: CacheFile = { v: 1, chain: [], highestVersion: floorVersion };
  /** The accepted policy whose admins may sign the next one; none in strict mode (pinned keys only). */
  const chainedFrom = (p: TeamPolicyV1 | undefined) => (p && !opts.strict ? { current: p } : {});
  let policy: TeamPolicyV1 | undefined;
  let refreshTimer: NodeJS.Timeout | undefined;
  let uploadTimer: NodeJS.Timeout | undefined;
  let inflight: Promise<void> | undefined;
  let uploading: Promise<void> | undefined;
  let backoffMs = 1_000;
  const grants = new Map<string, CachedGrant>();
  const logged = new Set<string>();
  const logOnce = (message: string): void => {
    if (logged.has(message)) return;
    logged.add(message);
    log(message);
  };

  function persist(): void {
    ensurePrivateDir(opts.dir);
    writeFileAtomic(cachePath, `${JSON.stringify(cache)}\n`);
  }

  /** Re-verify a chain of signed policies from the pinned keys; the last accepted one is returned. */
  function verifyChain(chain: SignedTeamPolicy[], minVersion: number): TeamPolicyV1 | undefined {
    let current: TeamPolicyV1 | undefined;
    for (const signed of chain) {
      const result = acceptPolicy(signed, { pinnedKeys: opts.pinnedKeys, team, origin, minVersion: current?.version ?? 0, now: now(), ...chainedFrom(current) });
      if (!result.ok) return undefined;
      current = result.policy;
    }
    return current && current.version >= minVersion ? current : undefined;
  }

  function loadCache(): void {
    let raw: string;
    try {
      raw = readFileSync(cachePath, "utf8");
    } catch {
      return;
    }
    try {
      const parsed = JSON.parse(raw) as CacheFile;
      if (parsed?.v !== 1 || !Array.isArray(parsed.chain) || !Number.isSafeInteger(parsed.highestVersion)) return;
      const highest = Math.max(parsed.highestVersion, floorVersion);
      cache = { ...parsed, highestVersion: highest };
      policy = verifyChain(parsed.chain, highest);
      if (!policy) {
        // Keep the rollback guard, drop what no longer verifies (expired or tampered).
        cache = { v: 1, chain: [], highestVersion: highest };
      }
    } catch {
      logOnce(`[cascet] team: ignoring an unreadable cache file ${cachePath}`);
    }
  }

  function scheduleRefresh(): void {
    if (closed) return;
    clearTimeout(refreshTimer);
    const seconds = policy?.statusMaxAgeSeconds ?? DEFAULT_STATUS_MAX_AGE_S;
    refreshTimer = setTimeout(() => {
      void refresh().catch(() => undefined).finally(scheduleRefresh);
    }, seconds * 1000);
    refreshTimer.unref();
  }

  function start(): void {
    if (started) return;
    started = true;
    loadCache();
    scheduleRefresh();
    if (journalHasItems()) scheduleUpload(0);
  }

  async function doRefresh(): Promise<void> {
    const response = await panel.getPolicy();
    if (response.status === 401 || response.status === 403) {
      // The panel no longer accepts this agent (revoked or removed): refuse until it does.
      cache.status = { state: `refused by the panel (${panelErrorMessage(response)})`, frozen: false };
      cache.fetchedAt = now().getTime();
      persist();
      return;
    }
    if (response.status !== 200) throw new PanelUnavailableError(`team panel answered ${panelErrorMessage(response)}`);
    const body = response.body as Partial<SignedTeamPolicy> & { status?: { state?: unknown; frozen?: unknown } };
    const status = body?.status;
    if (typeof status?.state !== "string" || typeof status.frozen !== "boolean") throw new PanelUnavailableError("team panel sent no status");
    const signed: SignedTeamPolicy = { policy: body.policy as TeamPolicyV1, signature: String(body.signature), signerKey: String(body.signerKey) };
    const sameAsCurrent =
      policy !== undefined && JSON.stringify(signed.policy) === JSON.stringify(policy) && cache.chain.at(-1)?.signature === signed.signature;
    if (!sameAsCurrent) {
      const result = acceptPolicy(signed, { pinnedKeys: opts.pinnedKeys, team, origin, minVersion: cache.highestVersion, now: now(), ...chainedFrom(policy) });
      if (!result.ok) {
        // A policy this bridge does not accept: its status is not trusted either.
        throw new PanelUnavailableError(`team policy refused: ${result.reason}`);
      }
      policy = result.policy;
      cache.chain = result.chained ? [...cache.chain, signed] : [signed];
      cache.highestVersion = Math.max(cache.highestVersion, result.policy.version);
    }
    cache.status = { state: status.state, frozen: status.frozen };
    cache.fetchedAt = now().getTime();
    persist();
  }

  function refresh(): Promise<void> {
    start();
    inflight ??= doRefresh()
      .catch(err => {
        logOnce(`[cascet] team: ${err instanceof Error ? err.message : String(err)}`);
        throw err;
      })
      .finally(() => {
        inflight = undefined;
      });
    return inflight;
  }

  /** Step 1: why the team rules cannot be applied now, or undefined. */
  function unavailableReason(): string | undefined {
    if (!policy) return "no valid team policy";
    const at = now().getTime();
    if (at >= Date.parse(policy.expiresAt)) return "the team policy expired";
    if (cache.fetchedAt === undefined || !cache.status) return "no team status";
    const age = Math.max(0, Math.floor((at - cache.fetchedAt) / 1000));
    if (age > policy.maxStalenessSeconds) return `the team status is ${age} s old, above the ${policy.maxStalenessSeconds} s limit`;
    if (cache.status.state === "revoked") return "this agent was revoked";
    if (cache.status.state !== "active") return `this agent is not active: ${cache.status.state}`;
    if (cache.status.frozen) return "the team is frozen";
    return undefined;
  }

  function statusAgeSeconds(): number | undefined {
    return cache.fetchedAt === undefined ? undefined : Math.max(0, Math.floor((now().getTime() - cache.fetchedAt) / 1000));
  }

  /** The cached grant for this request, if one matches and is valid. */
  function verifiedGrant(grant: unknown, signature: unknown, signerKey: unknown, req: Required<TeamGateRequest>, active: TeamPolicyV1): GrantV1 | string {
    if (typeof grant !== "object" || grant === null || typeof signature !== "string" || typeof signerKey !== "string") return "the grant is incomplete";
    const g = grant as GrantV1;
    const signer = signerKey.toLowerCase();
    if (!active.approvers.map(key => key.toLowerCase()).includes(signer)) return "the grant is signed by a key that is not a team approver";
    if (signer === agentKey()) return "the grant is signed by this agent itself";
    if (g.type !== "cascet.grant" || g.v !== 1 || typeof g.grant !== "string" || typeof g.validUntil !== "string") return "the grant is malformed";
    if (g.origin !== origin || g.team !== team || g.agent?.toLowerCase() !== agentKey()) return "the grant is for another team or agent";
    if (g.gateway !== req.gateway || g.tool !== req.tool) return "the grant is for another gateway or tool";
    if (g.payTo !== req.payTo || g.asset !== req.asset || g.network !== req.network) return "the grant is for another payee, token or network";
    if (!/^[0-9]{1,40}$/.test(String(g.maxAmountRaw)) || BigInt(g.maxAmountRaw) < BigInt(req.amountRaw)) return "the grant's amount is too small";
    if (!Number.isSafeInteger(g.uses) || g.uses < 1) return "the grant has no uses";
    if (!(now().getTime() < Date.parse(g.validUntil))) return "the grant expired";
    let valid = false;
    try {
      valid = verifyCasperText(signer, grantText(g), signature);
    } catch {
      valid = false;
    }
    return valid ? g : "the grant signature is invalid";
  }

  function findCachedGrant(req: Required<TeamGateRequest>): CachedGrant | undefined {
    for (const [id, entry] of grants) {
      const g = entry.grant;
      if (entry.usesLeft < 1 || !(now().getTime() < Date.parse(g.validUntil))) {
        grants.delete(id);
        continue;
      }
      if (g.gateway === req.gateway && g.tool === req.tool && g.payTo === req.payTo && g.asset === req.asset && g.network === req.network && BigInt(g.maxAmountRaw) >= BigInt(req.amountRaw)) {
        return entry;
      }
    }
    return undefined;
  }

  /** Step 5: a claimed grant, or the refusal. */
  async function approve(req: Required<TeamGateRequest>, active: TeamPolicyV1): Promise<{ ok: true } | { ok: false; reason: string }> {
    let entry = findCachedGrant(req);
    if (!entry) {
      let response;
      try {
        response = await panel.openApproval({
          gateway: req.gateway,
          tool: req.tool,
          payTo: req.payTo,
          asset: req.asset,
          network: req.network,
          amountRaw: req.amountRaw,
        });
      } catch (err) {
        return unavailable(`approval request failed: ${err instanceof Error ? err.message : String(err)}`);
      }
      if (response.status !== 200 && response.status !== 201) return unavailable(`approval request refused: ${panelErrorMessage(response)}`);
      const body = (response.body ?? {}) as { id?: unknown; approvalId?: unknown; status?: unknown; grant?: unknown; signature?: unknown; signerKey?: unknown };
      const id = String(body.id ?? body.approvalId ?? "").slice(0, 80).replace(/[^A-Za-z0-9_-]/g, "");
      const status = typeof body.status === "string" ? body.status : "pending";
      if (status === "granted" && body.grant) {
        const verified = verifiedGrant(body.grant, body.signature, body.signerKey, req, active);
        if (typeof verified === "string") return refuse(`team approval ${id} cannot be used: ${verified}`);
        entry = grants.get(verified.grant) ?? { grant: verified, usesLeft: verified.uses };
        grants.set(verified.grant, entry);
      } else if (status === "pending" || status === "granted") {
        return { ok: false, reason: `needs team approval ${id}; ${NOTHING_PAID}; call again after an approver grants it` };
      } else {
        return refuse(`team approval ${id} was ${status.slice(0, 20)}`);
      }
    }
    let claim;
    try {
      claim = await panel.claimGrant(entry.grant.grant);
    } catch (err) {
      return unavailable(`grant claim failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (claim.status !== 200) {
      grants.delete(entry.grant.grant);
      return refuse(`the team grant ${entry.grant.grant} could not be claimed (${panelErrorMessage(claim)})`);
    }
    entry.usesLeft -= 1;
    if (entry.usesLeft < 1) grants.delete(entry.grant.grant);
    return { ok: true };
  }

  // Reports journal ----------------------------------------------------------

  function journalLines(): string[] {
    try {
      return readFileSync(journalPath, "utf8").split("\n").filter(Boolean);
    } catch {
      return [];
    }
  }

  function journalHasItems(): boolean {
    return journalLines().length > 0;
  }

  function queueReport(item: Record<string, string>): void {
    ensurePrivateDir(opts.dir);
    withFileLock(journalLock, () => appendFileSync(journalPath, `${JSON.stringify(item)}\n`, { mode: 0o600 }));
    scheduleUpload(0);
  }

  function scheduleUpload(delayMs: number): void {
    if (closed || uploadTimer) return;
    uploadTimer = setTimeout(() => {
      uploadTimer = undefined;
      void flushReports().catch(() => undefined);
    }, delayMs);
    uploadTimer.unref();
  }

  async function uploadOnce(): Promise<void> {
    for (;;) {
      const lines = journalLines().slice(0, REPORT_BATCH);
      if (lines.length === 0) return;
      const items: unknown[] = [];
      for (const line of lines) {
        try {
          items.push(JSON.parse(line));
        } catch {
          // a torn line: dropped below
        }
      }
      const response = await panel.uploadReports(items);
      if (response.status !== 200 && response.status !== 201) throw new PanelUnavailableError(`report upload refused: ${panelErrorMessage(response)}`);
      const sent = new Set(lines);
      withFileLock(journalLock, () => {
        const rest = journalLines().filter(line => !sent.has(line));
        writeFileAtomic(journalPath, rest.length > 0 ? `${rest.join("\n")}\n` : "");
      });
    }
  }

  function flushReports(): Promise<void> {
    uploading ??= uploadOnce()
      .then(() => {
        backoffMs = 1_000;
      })
      .catch(err => {
        logOnce(`[cascet] team: report upload failed, will retry: ${err instanceof Error ? err.message : String(err)}`);
        const delay = backoffMs;
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        uploading = undefined;
        scheduleUpload(delay);
        throw err;
      })
      .finally(() => {
        uploading = undefined;
      });
    return uploading;
  }

  // The check ----------------------------------------------------------------

  async function check(request: TeamGateRequest): Promise<TeamGateDecision> {
    start();
    const req: Required<TeamGateRequest> = {
      network: request.network,
      payTo: request.payTo.toLowerCase(),
      asset: request.asset.toLowerCase(),
      amountRaw: request.amountRaw,
      tool: request.tool && request.tool.length > 0 ? request.tool : "unknown",
      gateway: request.gateway && request.gateway.length > 0 ? request.gateway : "unknown",
    };
    // Refresh before paying when the status is older than statusMaxAgeSeconds (bounded wait).
    const age = statusAgeSeconds();
    if (!policy || age === undefined || age > policy.statusMaxAgeSeconds) {
      await Promise.race([refresh().catch(() => undefined), new Promise(resolve => setTimeout(resolve, PANEL_FAST_TIMEOUT_MS).unref())]);
    }
    // 1. Team rules available.
    const why = unavailableReason();
    if (why) return unavailable(why);
    const active = policy!;
    const amount = BigInt(req.amountRaw);
    const limits = effectiveLimits(opts.local ?? { networks: [req.network] }, active, agentKey());
    // 2. Lists.
    if (!limits.networks.includes(req.network)) return refuse(`the team policy does not allow network ${req.network}`);
    if (!limits.allowedPayTo.includes(req.payTo)) return refuse(`the team policy does not allow paying ${short(req.payTo)}`);
    if (!limits.allowedAssets.includes(req.asset)) return refuse(`the team policy does not allow token ${short(req.asset)}`);
    // 3. Per-call cap (hard).
    const perCall = limits.maxPerCallRaw[req.asset];
    if (perCall === undefined) return refuse(`the team policy sets no per-call cap for token ${short(req.asset)}`);
    if (amount > perCall) return refuse(`${amount} raw units is above the team per-call cap of ${perCall}`);
    // 4. Day and month caps (checked again, atomically, when reserving).
    const caps = { day: limits.maxPerDayRaw[req.asset], month: limits.maxPerMonthRaw[req.asset] };
    let totals;
    try {
      totals = ledger().totals(req.network, req.asset);
    } catch (err) {
      return unavailable(`local ledger unreadable: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (caps.day !== undefined && totals.day + amount > caps.day) {
      return refuse(`the team day cap would be exceeded (${totals.day} of ${caps.day} raw units used today, this call ${amount})`);
    }
    if (caps.month !== undefined && totals.month + amount > caps.month) {
      return refuse(`the team month cap would be exceeded (${totals.month} of ${caps.month} raw units used this month, this call ${amount})`);
    }
    // 6 (before the claim, so a refused reservation never uses up a grant). Reserve under the lock.
    let reservation;
    try {
      reservation = ledger().reserve(req.network, req.asset, amount, caps);
    } catch (err) {
      return unavailable(`local ledger unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!reservation.ok) return refuse(reservation.reason);
    // 5. Approval above the soft threshold.
    const above = limits.approvalAboveRaw[req.asset];
    if (above !== undefined && amount > above) {
      const approved = await approve(req, active);
      if (!approved.ok) {
        reservation.release();
        return approved;
      }
    }
    let done = false;
    return {
      ok: true,
      commit: (info: PaymentInfo) => {
        if (done) return;
        done = true;
        if (!info.nonce) {
          log("[cascet] team: a signed payment had no nonce; it is not reported");
          return;
        }
        try {
          queueReport({
            nonce: info.nonce,
            payer: info.payer ?? "",
            payTo: req.payTo,
            asset: req.asset,
            network: req.network,
            amountRaw: req.amountRaw,
            validBefore: info.validBefore ?? "",
            tool: req.tool,
            gateway: req.gateway,
          });
        } catch (err) {
          log(`[cascet] team: could not queue a report: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
      release: () => {
        if (done) return;
        done = true;
        try {
          reservation.release();
        } catch (err) {
          log(`[cascet] team: could not release a ledger reservation: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    };
  }

  async function status(): Promise<TeamGateStatus> {
    await refresh().catch(() => undefined);
    const key = agentKey();
    const out: TeamGateStatus = {
      team,
      agentKey: key,
      accountHash: accountHashFromPublicKey(key),
      totals: [],
      queuedReports: journalLines().length,
    };
    const why = unavailableReason();
    if (why) out.unavailable = why;
    const age = statusAgeSeconds();
    if (age !== undefined) out.statusAgeSeconds = age;
    if (cache.status) {
      out.state = cache.status.state;
      out.frozen = cache.status.frozen;
    }
    if (policy) {
      out.policyVersion = policy.version;
      out.expiresAt = policy.expiresAt;
      const limits = effectiveLimits(opts.local ?? { networks: policy.networks }, policy, key);
      for (const network of limits.networks) {
        for (const asset of limits.allowedAssets) {
          const totals = ledger().totals(network, asset);
          const dayCap = limits.maxPerDayRaw[asset];
          const monthCap = limits.maxPerMonthRaw[asset];
          out.totals.push({
            network,
            asset,
            day: totals.day.toString(),
            ...(dayCap !== undefined ? { dayCap: dayCap.toString() } : {}),
            month: totals.month.toString(),
            ...(monthCap !== undefined ? { monthCap: monthCap.toString() } : {}),
          });
        }
      }
    }
    return out;
  }

  return {
    get agentKey() {
      return agentKey();
    },
    check,
    refresh,
    status,
    flushReports,
    close() {
      closed = true;
      clearTimeout(refreshTimer);
      clearTimeout(uploadTimer);
      uploadTimer = undefined;
    },
  };
}
