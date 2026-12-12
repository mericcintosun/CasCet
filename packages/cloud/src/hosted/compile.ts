import { cascetConfigSchema, OFFICIAL_WCSPR_PACKAGES, type CascetConfig } from "@cascet/core";
import { TESTNET, type CloudConfig } from "../config.js";

/**
 * The tenant config of one hosted gateway (design §7.3). The seller's fields
 * (name, upstream URL, header templates, payTo, tool prices, free tools) are
 * the only inputs; every platform field (facilitator, asset, receipts, host,
 * port, publicUrl, timeouts, settlement) comes from the cloud config. Anything
 * else in the spec is refused, so a seller can never set a facilitator,
 * eventsUrl, anchoring, a stdio upstream or a default price.
 */

/** The env name the hosted facilitator's api key is passed under (secret names cannot start with CASCET_). */
export const FACILITATOR_KEY_ENV = "CASCET_HOSTED_FACILITATOR_KEY";

export interface TenantSpec {
  slug: string;
  network: string;
  payTo: string;
  upstreamUrl: string;
  headers: Record<string, string>;
  tools: Record<string, { price: string; settleBeforeExecute?: boolean }>;
  freeTools: string[];
}

const SPEC_KEYS = new Set(["slug", "network", "payTo", "upstreamUrl", "headers", "tools", "freeTools"]);
const TOOL_KEYS = new Set(["price", "settleBeforeExecute"]);

export class CompileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompileError";
  }
}

/** A gateways row as stored. */
export interface GatewayRow {
  id: string;
  account_id: string;
  slug: string;
  name: string;
  network: string;
  upstream_url: string;
  upstream_headers_json: string;
  pay_to: string;
  tools_json: string;
  free_tools_json: string;
  status: "draft" | "approved" | "active" | "paused" | "deleted";
  approved_by: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export function specOf(gw: GatewayRow): TenantSpec {
  return {
    slug: gw.slug,
    network: gw.network,
    payTo: gw.pay_to,
    upstreamUrl: gw.upstream_url,
    headers: JSON.parse(gw.upstream_headers_json) as Record<string, string>,
    tools: JSON.parse(gw.tools_json) as TenantSpec["tools"],
    freeTools: JSON.parse(gw.free_tools_json) as string[],
  };
}

/** The env names the platform puts in a tenant's env next to the seller's secrets. */
export function platformEnv(cfg: Pick<CloudConfig, "facilitator" | "hosted">): Record<string, string> {
  const key = (cfg.hosted.facilitator ?? cfg.facilitator).apiKey;
  return key ? { [FACILITATOR_KEY_ENV]: key } : {};
}

export function compileTenantConfig(spec: TenantSpec, cfg: CloudConfig): CascetConfig {
  if (cfg.network !== TESTNET || spec.network !== TESTNET) throw new CompileError("hosted gateways are testnet only in this version");
  for (const key of Object.keys(spec)) if (!SPEC_KEYS.has(key)) throw new CompileError(`a seller cannot set "${key.slice(0, 40)}"`);
  let url: URL;
  try {
    url = new URL(spec.upstreamUrl);
  } catch {
    throw new CompileError("the upstream URL does not parse");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new CompileError("only an http(s) upstream can be hosted");
  for (const [name, entry] of Object.entries(spec.tools)) {
    for (const key of Object.keys(entry)) if (!TOOL_KEYS.has(key)) throw new CompileError(`a seller cannot set tools.${name}.${key.slice(0, 40)}`);
  }
  for (const value of Object.values(spec.headers)) {
    // The platform's own env names are never reachable from a seller's header.
    if (value.includes("${CASCET_")) throw new CompileError("a header cannot use a platform variable");
  }
  const facilitator = cfg.hosted.facilitator ?? cfg.facilitator;
  const wcspr = OFFICIAL_WCSPR_PACKAGES[TESTNET]!;
  return cascetConfigSchema.parse({
    name: `hosted-${spec.slug}`,
    network: TESTNET,
    payTo: spec.payTo,
    upstream: { type: "http", url: spec.upstreamUrl, headers: { ...spec.headers } },
    asset: {
      id: "wcspr",
      packageHash: `hash-${wcspr}`,
      name: "Wrapped CSPR",
      symbol: "WCSPR",
      decimals: 9,
      version: "1",
      tokensPerUsd: Number(cfg.assets.wcspr.tokensPerUsd),
    },
    facilitator: { url: facilitator.url, ...(facilitator.apiKey ? { apiKey: `\${${FACILITATOR_KEY_ENV}}` } : {}) },
    ...(cfg.settlementNodeUrl ? { settlement: { nodeUrl: cfg.settlementNodeUrl } } : {}),
    pricing: {
      tools: Object.fromEntries(
        Object.entries(spec.tools).map(([name, t]) => [name, { price: t.price, settleBeforeExecute: t.settleBeforeExecute ?? false }]),
      ),
      freeTools: [...spec.freeTools],
    },
    receipts: { expose: "off" },
    host: cfg.hosted.tenantHost,
    port: 0,
    publicUrl: cfg.publicOrigin,
    timeouts: { upstreamMs: 30_000 },
  });
}
