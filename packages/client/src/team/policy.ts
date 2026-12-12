import { policySha256, teamPolicyText, verifyCasperText, type TeamPolicyV1 } from "../cloud-protocol.js";
import { normalizeAllowedPayTo, normalizeAssetHash, RAW_AMOUNT_PATTERN } from "../policy.js";

/** A team policy as the panel serves it: the document, the admin's signature and the signing key. */
export interface SignedTeamPolicy {
  policy: TeamPolicyV1;
  signature: string;
  signerKey: string;
}

export interface AcceptPolicyOptions {
  /** Admin public keys pinned by the buyer (CASCET_TEAM_KEYS). */
  pinnedKeys: readonly string[];
  team: string;
  /** Origin of the team panel (CASCET_TEAM_URL), e.g. "https://cloud.example". */
  origin: string;
  /** Highest policy version accepted before: an older one is a rollback. */
  minVersion: number;
  now: Date;
  /** The policy accepted before; its admins may sign the next version (chained trust). */
  current?: TeamPolicyV1;
}

export type AcceptPolicyResult = { ok: true; policy: TeamPolicyV1; chained: boolean } | { ok: false; reason: string };

const PUBLIC_KEY = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;
const MAX_POLICY_DAYS = 30;

/**
 * Accept a signed team policy only if its signature is valid by a pinned admin
 * key (or by an admin of the policy accepted before), it names this team and
 * panel origin, it is not older than the highest version seen, and it has not
 * expired (design §8.2).
 */
export function acceptPolicy(signed: unknown, opts: AcceptPolicyOptions): AcceptPolicyResult {
  if (typeof signed !== "object" || signed === null) return { ok: false, reason: "no policy" };
  const { policy, signature, signerKey } = signed as Partial<SignedTeamPolicy>;
  const shape = policyShapeError(policy);
  if (shape) return { ok: false, reason: `malformed policy: ${shape}` };
  const p = policy as TeamPolicyV1;
  if (typeof signature !== "string" || typeof signerKey !== "string") return { ok: false, reason: "unsigned policy" };
  const signer = signerKey.trim().toLowerCase();
  const pinned = opts.pinnedKeys.map(key => key.trim().toLowerCase());
  const chainedAdmins = opts.current ? opts.current.admins.map(key => key.toLowerCase()) : [];
  const isPinned = pinned.includes(signer);
  if (!isPinned && !chainedAdmins.includes(signer)) return { ok: false, reason: "signed by a key that is neither pinned nor an admin of the accepted policy" };
  const text = teamPolicyText({ origin: p.origin, team: p.team, version: p.version, expires: p.expiresAt, policySha256: policySha256(p) });
  if (!verifyCasperText(signer, text, signature)) return { ok: false, reason: "invalid policy signature" };
  if (p.team !== opts.team) return { ok: false, reason: "policy is for another team" };
  if (p.origin !== opts.origin) return { ok: false, reason: "policy is for another panel origin" };
  if (p.version < opts.minVersion) return { ok: false, reason: `policy version ${p.version} is older than version ${opts.minVersion} seen before` };
  const now = opts.now.getTime();
  if (now >= Date.parse(p.expiresAt)) return { ok: false, reason: "policy expired" };
  return { ok: true, policy: p, chained: !isPinned };
}

function isAmountMap(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(([asset, raw]) => /^[0-9a-f]{64}$/.test(asset) && typeof raw === "string" && RAW_AMOUNT_PATTERN.test(raw));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

/** Why a value is not a well-formed TeamPolicyV1, or undefined when it is. */
export function policyShapeError(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return "not an object";
  const p = value as Record<string, unknown>;
  if (p.type !== "cascet.team-policy" || p.v !== 1) return "type/v";
  if (typeof p.team !== "string" || typeof p.origin !== "string") return "team/origin";
  if (!Number.isSafeInteger(p.version) || (p.version as number) < 1) return "version";
  const issued = typeof p.issuedAt === "string" ? Date.parse(p.issuedAt) : Number.NaN;
  const expires = typeof p.expiresAt === "string" ? Date.parse(p.expiresAt) : Number.NaN;
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || expires <= issued) return "issuedAt/expiresAt";
  if (expires - issued > MAX_POLICY_DAYS * 86_400_000) return "valid for more than 30 days";
  const maxAge = p.statusMaxAgeSeconds;
  const stale = p.maxStalenessSeconds;
  if (!Number.isSafeInteger(maxAge) || (maxAge as number) < 1 || !Number.isSafeInteger(stale) || (stale as number) < (maxAge as number)) {
    return "statusMaxAgeSeconds/maxStalenessSeconds";
  }
  for (const key of ["networks", "allowedPayTo", "allowedAssets", "admins", "approvers"] as const) {
    if (!isStringList(p[key])) return key;
  }
  if (!(p.admins as string[]).every(key => PUBLIC_KEY.test(key.toLowerCase()))) return "admins";
  if (!(p.approvers as string[]).every(key => PUBLIC_KEY.test(key.toLowerCase()))) return "approvers";
  if (!isAmountMap(p.maxPerCallRaw)) return "maxPerCallRaw";
  for (const key of ["maxPerDayRaw", "maxPerMonthRaw", "approvalAboveRaw"] as const) {
    if (p[key] !== undefined && !isAmountMap(p[key])) return key;
  }
  if (p.agents !== undefined) {
    if (typeof p.agents !== "object" || p.agents === null) return "agents";
    for (const entry of Object.values(p.agents as Record<string, unknown>)) {
      if (typeof entry !== "object" || entry === null) return "agents";
      const limits = (entry as { maxPerDayRaw?: unknown }).maxPerDayRaw;
      if (limits !== undefined && !isAmountMap(limits)) return "agents.maxPerDayRaw";
    }
  }
  return undefined;
}

/** The buyer's own mandatory limits (CASCET_*), as normalized by SpendPolicy. */
export interface LocalLimits {
  networks: readonly string[];
  /** Undefined: any payee (only with --allow-any-seller). */
  allowedPayTo?: readonly string[];
  /** Undefined: any asset (only with --allow-any-seller). */
  allowedAssets?: readonly string[];
  maxPerCallRaw?: bigint;
}

/** Limits that apply to one agent: local ∩ team, per asset (bare hex). */
export interface EffectiveLimits {
  networks: string[];
  allowedPayTo: string[];
  allowedAssets: string[];
  /** Hard per-call cap per asset. An asset without one cannot be paid. */
  maxPerCallRaw: Record<string, bigint>;
  maxPerDayRaw: Record<string, bigint>;
  maxPerMonthRaw: Record<string, bigint>;
  approvalAboveRaw: Record<string, bigint>;
}

function min(a: bigint | undefined, b: bigint | undefined): bigint | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return a < b ? a : b;
}

function amounts(map: Record<string, string> | undefined): Map<string, bigint> {
  const out = new Map<string, bigint>();
  for (const [asset, raw] of Object.entries(map ?? {})) out.set(asset.toLowerCase(), BigInt(raw));
  return out;
}

function safe<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch {
    return undefined;
  }
}

/**
 * local ∩ team: sets are intersected, numbers take the minimum. A team value
 * can only make a limit stricter; it never loosens a local one.
 */
export function effectiveLimits(local: LocalLimits, team: TeamPolicyV1, agentKey: string): EffectiveLimits {
  const teamNetworks = new Set(team.networks);
  const networks = local.networks.filter(network => teamNetworks.has(network));
  const teamPayTo = new Set(team.allowedPayTo.map(payTo => safe(() => normalizeAllowedPayTo(payTo))).filter((x): x is string => !!x));
  const localPayTo = local.allowedPayTo?.map(payTo => safe(() => normalizeAllowedPayTo(payTo))).filter((x): x is string => !!x);
  const allowedPayTo = (localPayTo ?? [...teamPayTo]).filter(payTo => teamPayTo.has(payTo));
  const teamAssets = new Set(team.allowedAssets.map(asset => safe(() => normalizeAssetHash(asset))).filter((x): x is string => !!x));
  const localAssets = local.allowedAssets?.map(asset => safe(() => normalizeAssetHash(asset))).filter((x): x is string => !!x);
  const allowedAssets = (localAssets ?? [...teamAssets]).filter(asset => teamAssets.has(asset));

  const perCall = amounts(team.maxPerCallRaw);
  const perDay = amounts(team.maxPerDayRaw);
  const perMonth = amounts(team.maxPerMonthRaw);
  const approval = amounts(team.approvalAboveRaw);
  const agentEntry = Object.entries(team.agents ?? {}).find(([key]) => key.toLowerCase() === agentKey.toLowerCase())?.[1];
  const agentDay = amounts(agentEntry?.maxPerDayRaw);

  const out: EffectiveLimits = { networks, allowedPayTo, allowedAssets, maxPerCallRaw: {}, maxPerDayRaw: {}, maxPerMonthRaw: {}, approvalAboveRaw: {} };
  for (const asset of allowedAssets) {
    const call = perCall.get(asset);
    // No team per-call cap for an asset: it cannot be paid (fail closed).
    if (call !== undefined) out.maxPerCallRaw[asset] = min(call, local.maxPerCallRaw)!;
    const day = min(perDay.get(asset), agentDay.get(asset));
    if (day !== undefined) out.maxPerDayRaw[asset] = day;
    const month = perMonth.get(asset);
    if (month !== undefined) out.maxPerMonthRaw[asset] = month;
    const above = approval.get(asset);
    if (above !== undefined) out.approvalAboveRaw[asset] = above;
  }
  return out;
}
