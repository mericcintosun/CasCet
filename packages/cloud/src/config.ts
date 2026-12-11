import { readFileSync } from "node:fs";
import net from "node:net";
import { isLoopbackHostname, isValidEnvTemplate, normalizePayTo, resolveEnvTemplate, type EnvSource } from "@cascet/core";
import { z } from "zod";
import { SKUS, type Sku } from "./catalog.js";

/**
 * CasCet Cloud config (design §10): one JSON file plus a few env switches.
 * The schema has no field for a private key or a key path, on purpose: the
 * service never holds a chain key.
 */

export const TESTNET = "casper:casper-test";
export const MAINNET = "casper:casper";

const PUBLIC_KEY = /^(01[0-9a-f]{64}|02[0-9a-f]{66})$/;
/** At most 9 decimals: the gateways and the plans list compute the same amount from it. */
const DECIMAL = /^\d+(\.\d{1,9})?$/;
const USD = /^\$\d+(\.\d{1,9})?$/;
const ENV_ONLY = /^\$\{[A-Z_][A-Z0-9_]*\}$/;

const isoDate = z.string().refine(value => Number.isFinite(Date.parse(value)), "expected an ISO-8601 date");
const httpUrl = z.string().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHostname(url.hostname));
  } catch {
    return false;
  }
}, "expected an https:// URL (http:// only to this machine)");

const facilitatorSchema = z.strictObject({
  url: httpUrl,
  apiKey: z
    .string()
    .refine(value => ENV_ONLY.test(value) && isValidEnvTemplate(value), 'apiKey must be an environment reference like "${CSPR_CLOUD_KEY}", never the key itself')
    .optional(),
});

const rateSchema = z.strictObject({
  tokensPerUsd: z
    .string()
    .regex(DECIMAL, "tokensPerUsd must be a decimal string like \"585\" (at most 9 decimals)")
    .refine(value => Number(value) > 0, "tokensPerUsd must be above zero"),
  rateSetAt: isoDate,
  rateMaxAgeHours: z.number().int().positive().default(24),
});

const skuPrices = z
  .record(z.string(), z.string().regex(USD, 'prices are USD strings like "$0.01"'))
  .refine(prices => Object.keys(prices).every(key => (SKUS as readonly string[]).includes(key)), "unknown SKU in catalog.prices")
  .default({});

export const cloudConfigSchema = z.strictObject({
  network: z.enum([TESTNET, MAINNET]),
  listen: z
    .strictObject({ host: z.string().min(1).default("127.0.0.1"), port: z.number().int().min(0).max(65535).default(4600) })
    .default({ host: "127.0.0.1", port: 4600 }),
  publicOrigin: httpUrl.refine(value => new URL(value).origin === value.replace(/\/$/, ""), "publicOrigin must be an origin (no path)"),
  dataDir: z.string().min(1),
  adminPublicKeys: z
    .array(z.string().transform(value => value.trim().toLowerCase()).pipe(z.string().regex(PUBLIC_KEY, "admin keys are Casper public keys (01.. or 02..)")))
    .default([]),
  revenue: z.strictObject({
    payTo: z.string().transform((value, ctx) => {
      try {
        return normalizePayTo(value);
      } catch (err) {
        ctx.addIssue({ code: "custom", message: err instanceof Error ? err.message : String(err) });
        return z.NEVER;
      }
    }),
  }),
  facilitator: facilitatorSchema,
  settlementNodeUrl: httpUrl.optional(),
  assets: z.strictObject({ wcspr: rateSchema, cx402: rateSchema.optional() }),
  billing: z
    .strictObject({ salesOpen: z.boolean().default(false), requireSession: z.boolean().default(true), mainnet: z.boolean().default(false) })
    .default({ salesOpen: false, requireSession: true, mainnet: false }),
  catalog: z
    .strictObject({ showPrices: z.boolean().default(false), prices: skuPrices })
    .default({ showPrices: false, prices: {} }),
  pilot: z.strictObject({ endsAt: isoDate.default("2027-03-31T23:59:59Z") }).default({ endsAt: "2027-03-31T23:59:59Z" }),
  lapse: z
    .strictObject({ graceDays: z.number().int().min(0).default(7), suspendDays: z.number().int().min(1).default(30) })
    .default({ graceDays: 7, suspendDays: 30 }),
  hosted: z
    .strictObject({
      enabled: z.boolean().default(false),
      maxTenants: z.number().int().min(0).max(50).default(5),
      maxGatewaysPerAccount: z.number().int().min(0).default(1),
      maxPaidCallsPerDay: z.number().int().min(0).default(20),
      freeCallsPerMinute: z.number().int().min(0).default(30),
      ownHostnames: z.array(z.string()).default([]),
      blockedIps: z.array(z.string().refine(isIpOrCidr, "blockedIps holds IP addresses or CIDR ranges (e.g. 203.0.113.7 or 2001:db8::/64)")).default([]),
      allowLoopbackUpstream: z.boolean().default(false),
      /** Loopback address the in-process gateways (tenants and billing) listen on (production: 127.0.0.2, so nft can allow only it). */
      tenantHost: z
        .string()
        .refine(value => net.isIP(value) === 4 && value.startsWith("127."), "tenantHost must be a 127.x.y.z address")
        .default("127.0.0.1"),
      /** DNS servers for upstream lookups (production: ["127.0.0.53"]); empty = the system's. */
      dnsServers: z.array(z.string().refine(value => net.isIP(value) !== 0, "dnsServers holds IP addresses")).default([]),
      facilitator: facilitatorSchema.optional(),
    })
    .default({
      enabled: false,
      maxTenants: 5,
      maxGatewaysPerAccount: 1,
      maxPaidCallsPerDay: 20,
      freeCallsPerMinute: 30,
      ownHostnames: [],
      blockedIps: [],
      allowLoopbackUpstream: false,
      tenantHost: "127.0.0.1",
      dnsServers: [],
    }),
  usageFee: z
    .strictObject({
      enabled: z.boolean().default(false),
      perCallNanoUsd: z.string().regex(/^\d+$/, "perCallNanoUsd is an integer string").default("0"),
      legalMemoRef: z.string().default(""),
    })
    .default({ enabled: false, perCallNanoUsd: "0", legalMemoRef: "" }),
  teams: z
    .strictObject({
      enabled: z.boolean().default(false),
      maxAgentsPerTeam: z.number().int().min(1).default(10),
      approvalTtlMinutes: z.number().int().min(1).default(30),
      /** Teams one account may own: the team plan is priced per team. */
      maxTeamsPerAccount: z.number().int().min(1).default(1),
    })
    .default({ enabled: false, maxAgentsPerTeam: 10, approvalTtlMinutes: 30, maxTeamsPerAccount: 1 }),
});

export type CloudConfig = z.infer<typeof cloudConfigSchema> & { catalog: { prices: Partial<Record<Sku, string>> } };
export type CloudConfigInput = z.input<typeof cloudConfigSchema>;

export interface FeatureFlags {
  /** Billing on mainnet: network mainnet, config billing.mainnet AND env CASCET_CLOUD_MAINNET=on. */
  mainnetBilling: boolean;
  /** The usage fee is charged: all four locks are on. */
  usageFeeLive: boolean;
  /** Hosted gateways may use http://127.0.0.1 upstreams (tests, e2e). */
  devLoopback: boolean;
}

/** A field name that looks like a key or key file (refused anywhere in the config). */
const KEY_FIELD = /(path|pem|privatekey|secretkey|seed|mnemonic)$/i;

function findKeyField(value: unknown, where: string): string | undefined {
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) {
      const found = findKeyField(item, `${where}[${i}]`);
      if (found) return found;
    }
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (KEY_FIELD.test(key)) return where ? `${where}.${key}` : key;
      const found = findKeyField(item, where ? `${where}.${key}` : key);
      if (found) return found;
    }
  }
  return undefined;
}

export class CloudConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudConfigError";
  }
}

/** An IPv4/IPv6 address, or a CIDR range of one. */
export function isIpOrCidr(value: string): boolean {
  const [address = "", prefix, ...rest] = value.split("/");
  const family = net.isIP(address);
  if (family === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (family === 4 ? 32 : 128);
}

function listenIsLoopback(cfg: Pick<CloudConfig, "listen">): boolean {
  return isLoopbackHostname(cfg.listen.host);
}

/**
 * Parse and check a config object: schema, the refusals of design §10, then
 * `${NAME}` references in facilitator api keys (values never logged).
 */
export function parseCloudConfig(input: unknown, env: EnvSource): CloudConfig {
  const keyField = findKeyField(input, "");
  if (keyField) {
    throw new CloudConfigError(`config field "${keyField}" is not allowed: CasCet Cloud never holds a private key or a key path`);
  }
  const parsed = cloudConfigSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(issue => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");
    throw new CloudConfigError(`invalid CasCet Cloud config: ${issues}`);
  }
  const cfg = parsed.data as CloudConfig;
  const devOn = env.CASCET_CLOUD_DEV === "on";

  if (cfg.network === MAINNET) {
    if (!cfg.billing.mainnet || env.CASCET_CLOUD_MAINNET !== "on") {
      throw new CloudConfigError("mainnet needs both locks: billing.mainnet: true in the config AND CASCET_CLOUD_MAINNET=on in the environment");
    }
    if (cfg.hosted.enabled) throw new CloudConfigError("hosted gateways are testnet only in this version: set hosted.enabled to false on mainnet");
    if (cfg.assets.cx402) throw new CloudConfigError("assets.cx402 is a test token: testnet only");
    if (cfg.hosted.allowLoopbackUpstream) throw new CloudConfigError("hosted.allowLoopbackUpstream is for testnet tests only");
    const missing = SKUS.filter(sku => cfg.catalog.prices[sku] === undefined);
    if (missing.length > 0) throw new CloudConfigError(`mainnet needs a price for every SKU in catalog.prices; missing: ${missing.join(", ")}`);
  }
  if (cfg.hosted.allowLoopbackUpstream && env.NODE_ENV === "production") {
    throw new CloudConfigError("hosted.allowLoopbackUpstream is for tests only: refused with NODE_ENV=production");
  }
  if (cfg.hosted.enabled && !cfg.hosted.blockedIps.some(ip => net.isIP(ip.split("/")[0]!) === 4)) {
    throw new CloudConfigError("hosted.enabled needs hosted.blockedIps with this server's public IPv4 address (and its IPv6 address, if it has one)");
  }
  if (devOn && !listenIsLoopback(cfg)) {
    throw new CloudConfigError("CASCET_CLOUD_DEV=on is only allowed with a loopback listen host");
  }
  if (cfg.hosted.allowLoopbackUpstream && !(devOn && cfg.network === TESTNET && listenIsLoopback(cfg))) {
    throw new CloudConfigError("hosted.allowLoopbackUpstream needs CASCET_CLOUD_DEV=on, the testnet and a loopback listen host");
  }
  const revenue = cfg.revenue.payTo;
  if (!/^00[0-9a-f]{64}$/.test(revenue)) throw new CloudConfigError('revenue.payTo must be an account address ("00" + 64 hex)');

  const facilitator = { ...cfg.facilitator };
  if (facilitator.apiKey !== undefined) facilitator.apiKey = resolveEnvTemplate(facilitator.apiKey, "facilitator.apiKey", env);
  const hosted = { ...cfg.hosted };
  if (hosted.facilitator?.apiKey !== undefined) {
    hosted.facilitator = { ...hosted.facilitator, apiKey: resolveEnvTemplate(hosted.facilitator.apiKey, "hosted.facilitator.apiKey", env) };
  }
  return { ...cfg, publicOrigin: cfg.publicOrigin.replace(/\/$/, ""), facilitator, hosted };
}

/** Read a JSON config file and parse it with {@link parseCloudConfig}. */
export function loadConfig(path: string, env: EnvSource): CloudConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new CloudConfigError(`cannot read the config file ${path}: ${err instanceof Error ? err.message : String(err)}`);
  }
  return parseCloudConfig(raw, env);
}

export function featureFlags(cfg: CloudConfig, env: EnvSource): FeatureFlags {
  let fee = 0n;
  try {
    fee = BigInt(cfg.usageFee.perCallNanoUsd);
  } catch {
    fee = 0n;
  }
  return {
    mainnetBilling: cfg.network === MAINNET && cfg.billing.mainnet && env.CASCET_CLOUD_MAINNET === "on",
    usageFeeLive: cfg.usageFee.enabled && env.CASCET_CLOUD_USAGE_FEE === "on" && fee > 0n && cfg.usageFee.legalMemoRef.trim() !== "",
    devLoopback: cfg.hosted.allowLoopbackUpstream && env.CASCET_CLOUD_DEV === "on" && cfg.network === TESTNET && listenIsLoopback(cfg),
  };
}
