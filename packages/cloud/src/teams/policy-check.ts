import type { TeamPolicyV1 } from "@cascet/client";
import { z } from "zod";

/**
 * Shape of a team policy v1 (design §8.1). Strict and without defaults: the
 * server must hash exactly the object the admin signed, so nothing is added
 * or dropped here.
 */

export const PUBLIC_KEY_RE = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;
export const ACCOUNT_HASH_RE = /^00[0-9a-f]{64}$/;
export const ASSET_RE = /^[0-9a-f]{64}$/;
export const NETWORK_RE = /^casper:[a-z0-9-]{1,32}$/;
export const AMOUNT_RE = /^[0-9]{1,40}$/;

export const MAX_POLICY_DAYS = 30;
const DAY_MS = 86_400_000;

const iso = z.string().max(40).refine(v => Number.isFinite(Date.parse(v)), "must be an ISO date");
const publicKey = z.string().regex(PUBLIC_KEY_RE, 'must be a lower-case Casper public key ("01"/"02" + hex)');
const positiveAmount = z
  .string()
  .regex(AMOUNT_RE, "must be a whole number of raw token units (1-40 digits)")
  .refine(v => BigInt(v) > 0n, "must be greater than 0");
const assetAmounts = z.record(z.string().regex(ASSET_RE, "asset keys are bare 64-hex contract hashes"), positiveAmount);

export const teamPolicySchema = z
  .strictObject({
    type: z.literal("cascet.team-policy"),
    v: z.literal(1),
    team: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    origin: z.string().min(1).max(200),
    version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    issuedAt: iso,
    expiresAt: iso,
    statusMaxAgeSeconds: z.number().int().min(30).max(3600),
    maxStalenessSeconds: z.number().int().max(86_400),
    networks: z.array(z.string().regex(NETWORK_RE, "networks are Casper CAIP-2 ids")).min(1).max(4),
    allowedPayTo: z.array(z.string().regex(ACCOUNT_HASH_RE, 'payTo entries are "00" + 64 hex')).max(200),
    allowedAssets: z.array(z.string().regex(ASSET_RE, "assets are bare 64-hex contract hashes")).max(20),
    maxPerCallRaw: assetAmounts,
    maxPerDayRaw: assetAmounts.optional(),
    maxPerMonthRaw: assetAmounts.optional(),
    approvalAboveRaw: assetAmounts.optional(),
    agents: z
      .record(
        publicKey,
        z.strictObject({ label: z.string().max(80).optional(), maxPerDayRaw: assetAmounts.optional() }),
      )
      .optional(),
    admins: z.array(publicKey).min(1).max(20),
    approvers: z.array(publicKey).max(20),
  })
  .superRefine((p, ctx) => {
    const issued = Date.parse(p.issuedAt);
    const expires = Date.parse(p.expiresAt);
    if (expires <= issued) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "expiresAt must be after issuedAt" });
    if (expires - issued > MAX_POLICY_DAYS * DAY_MS) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: `a policy is valid for at most ${MAX_POLICY_DAYS} days` });
    }
    if (p.maxStalenessSeconds < p.statusMaxAgeSeconds) {
      ctx.addIssue({ code: "custom", path: ["maxStalenessSeconds"], message: "maxStalenessSeconds must be at least statusMaxAgeSeconds" });
    }
  });

export type CheckedPolicy = z.infer<typeof teamPolicySchema>;

/** Parse a policy; returns the policy or a one-line reason. */
export function checkTeamPolicy(input: unknown): { ok: true; policy: TeamPolicyV1 } | { ok: false; reason: string } {
  const parsed = teamPolicySchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? issue.path.join(".") : "policy";
    return { ok: false, reason: `${where}: ${issue?.message ?? "invalid"}` };
  }
  return { ok: true, policy: parsed.data as TeamPolicyV1 };
}
