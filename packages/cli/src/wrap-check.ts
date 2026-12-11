import {
  assetsForPrice,
  DEFAULT_FACILITATOR_NAME,
  DEFAULT_FACILITATOR_URL,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  EXPECTED_SETTLE_FEE_MOTES_BY_STYLE,
  facilitatorFor,
  hasEnvReference,
  isHostedFacilitatorUrl,
  isKnownCep3009Asset,
  isOfficialWcspr,
  NETWORK_CASPER_MAINNET,
  usdPriceToTokenUnits,
  type CascetConfig,
  type ResolvedAsset,
  shellQuote,
  type ToolPrice,
} from "@cascet/core";
import { CSPR_CLOUD_TOKEN_REFERENCE } from "./init-template.js";

/** Config issues reported by zod, one per line with its path. */
export function formatConfigIssues(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): string {
  return issues
    .map(issue => `  - ${issue.path.map(String).join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
}

/** Every startup warning `cascet wrap` prints for a parsed config. */
export function wrapWarnings(
  cfg: Pick<CascetConfig, "payTo" | "network" | "asset" | "facilitator"> & Partial<Pick<CascetConfig, "assets" | "facilitators">>,
): string[] {
  return [...payToWarnings(cfg), ...facilitatorWarnings(cfg)];
}

/**
 * Startup warning about a contract-package payTo (the schema stores one as
 * "01" + hex; a public key never gets this far). CasCet's self-hosted
 * facilitator refuses such a payee, facilitators built on
 * @make-software/casper-x402 1.0.0 settle any payTo as an account hash, and
 * CasCet buyers refuse to pay it.
 */
export function payToWarnings(cfg: Pick<CascetConfig, "payTo">): string[] {
  if (!cfg.payTo.startsWith("01")) return [];
  return [
    `WARNING: payTo ${cfg.payTo} is a contract package (e.g. a RevenueSplit), not an account hash. CasCet's ` +
      "self-hosted facilitator refuses contract-package payees; facilitators built on @make-software/casper-x402 " +
      "1.0.0 settle every payTo as an account hash, so this revenue would be credited to an account nobody controls; " +
      'and CasCet buyers refuse to pay a contract-package payee. Use your account hash (run "cascet account-hash ' +
      '<public-key>") until a facilitator supports contract payees.',
  ];
}

/**
 * Startup warnings about the facilitators (M03): the hosted facilitator only
 * settles CEP-3009 `value` tokens, so pairing it with any other asset makes
 * every settlement revert. Each asset is checked against its own facilitator.
 */
export function facilitatorWarnings(
  cfg: Pick<CascetConfig, "network" | "asset" | "facilitator"> & Partial<Pick<CascetConfig, "assets" | "facilitators">>,
): string[] {
  const warnings: string[] = [];
  const keyless = new Set<string>();
  for (const asset of cfg.assets ?? [cfg.asset]) {
    const name = asset.facilitator ?? DEFAULT_FACILITATOR_NAME;
    const named = cfg.facilitators && Object.hasOwn(cfg.facilitators, name) ? cfg.facilitators[name] : undefined;
    const facilitator = named ?? cfg.facilitator;
    if (!isHostedFacilitatorUrl(facilitator.url)) continue;
    const field = name === DEFAULT_FACILITATOR_NAME ? "facilitator" : `facilitators.${name}`;
    if (!isKnownCep3009Asset(cfg.network, asset.packageHash)) {
      warnings.push(
        `WARNING: ${field}.url is the hosted facilitator (${DEFAULT_FACILITATOR_URL}), which only settles CEP-3009 ` +
          `tokens whose transfer_with_authorization takes \`value\` (e.g. the official Wrapped CSPR). asset ` +
          `${asset.packageHash} on ${cfg.network} is not known to be one. CasCet's own x402 token takes \`amount\`, ` +
          `so every settlement there reverts (User error: 64658). Point ${field}.url at a self-hosted facilitator ` +
          `(default ${DEFAULT_SELF_HOSTED_FACILITATOR_URL}) or switch to a CEP-3009 asset.`,
      );
    }
    if (!facilitator.apiKey) keyless.add(field);
  }
  for (const field of keyless) {
    warnings.push(`WARNING: the hosted facilitator needs a CSPR.cloud access token in ${field}.apiKey.`);
  }
  return warnings;
}

/**
 * Names of `upstream.env` variables that usually hold a secret (an API key, a
 * token, a password, credentials), such as CHAINGPT_API_KEY or DB_PASSWORD.
 */
const SECRET_ENV_NAME = /KEY|TOKEN|SECRET|PASS|AUTH|CRED|BEARER|COOKIE/i;

/**
 * Startup warning when group or others can read the config file and it holds
 * values written out where a secret goes, without a `${NAME}` reference: a
 * facilitator `apiKey`, an `upstream.headers` value of an http upstream, or an
 * `upstream.env` value of a stdio upstream whose name looks secret
 * ({@link SECRET_ENV_NAME}). It names the fields, never their values. POSIX
 * permissions only (Windows has no mode bits to check).
 */
export function literalSecretWarnings(
  cfg: Pick<CascetConfig, "upstream" | "facilitator"> & Partial<Pick<CascetConfig, "facilitators">>,
  file: { path: string; mode: number },
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (platform === "win32" || (file.mode & 0o044) === 0) return [];
  const fields: string[] = [];
  const facilitators = cfg.facilitators ?? { [DEFAULT_FACILITATOR_NAME]: cfg.facilitator };
  // The top-level facilitator first, then the named ones in config order.
  const entries = Object.entries(facilitators).sort(([a], [b]) => Number(b === DEFAULT_FACILITATOR_NAME) - Number(a === DEFAULT_FACILITATOR_NAME));
  for (const [name, entry] of entries) {
    if (entry.apiKey === undefined || hasEnvReference(entry.apiKey)) continue;
    fields.push(name === DEFAULT_FACILITATOR_NAME ? "facilitator.apiKey" : `facilitators.${name}.apiKey`);
  }
  if (cfg.upstream.type === "http") {
    for (const [name, value] of Object.entries(cfg.upstream.headers ?? {})) {
      if (!hasEnvReference(value)) fields.push(`upstream.headers.${name}`);
    }
  } else {
    for (const [name, value] of Object.entries(cfg.upstream.env ?? {})) {
      if (SECRET_ENV_NAME.test(name) && !hasEnvReference(value)) fields.push(`upstream.env.${name}`);
    }
  }
  if (fields.length === 0) return [];
  const mode = (file.mode & 0o777).toString(8).padStart(3, "0");
  return [
    `WARNING: ${file.path} is readable by group or others (mode ${mode}) and holds ${fields.join(", ")} written out: ` +
      `keep secrets in the gateway's environment and refer to them (for example "apiKey": "${CSPR_CLOUD_TOKEN_REFERENCE}"), ` +
      `or run chmod 600 ${shellQuote(file.path)}.`,
  ];
}

/** CSPR has 9 decimals: one CSPR is 10^9 motes. */
const CSPR_DECIMALS = 9;

/** `raw` units of a token with `decimals` decimals as a plain decimal number: 5850000000 at 9 decimals is "5.85". */
export function formatTokenUnits(raw: bigint, decimals: number): string {
  const digits = raw.toString().padStart(decimals + 1, "0");
  if (decimals === 0) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return fraction ? `${digits.slice(0, -decimals)}.${fraction}` : digits.slice(0, -decimals);
}

/** A configured price and what it prices: a tool of pricing.tools, or every other tool (pricing.default). */
interface ConfiguredPrice {
  tool: string;
  price: ToolPrice;
}

/** Every configured price: the tools of pricing.tools in config order, then pricing.default. */
function configuredPrices(cfg: Pick<CascetConfig, "pricing">): ConfiguredPrice[] {
  const prices = Object.entries(cfg.pricing.tools).map(([tool, price]) => ({ tool, price }));
  if (cfg.pricing.default) prices.push({ tool: "any other tool (pricing.default)", price: cfg.pricing.default });
  return prices;
}

/** `price` in raw units of `asset`, or undefined when it does not convert (the gateway refuses it at start-up). */
function tokenUnits(price: ToolPrice, asset: ResolvedAsset): bigint | undefined {
  try {
    return usdPriceToTokenUnits(price.price, asset);
  } catch {
    return undefined;
  }
}

/**
 * What each priced tool costs in each token it accepts, one line per tool and
 * token, such as `get_price: $0.01 = 5.85 WCSPR (5850000000 raw) at 585 tokens/USD`.
 * A price that does not convert is left out: the gateway refuses to start
 * with it, and says why.
 */
export function priceLines(cfg: Pick<CascetConfig, "assets" | "pricing">): string[] {
  const lines: string[] = [];
  for (const { tool, price } of configuredPrices(cfg)) {
    for (const asset of assetsForPrice(cfg, price)) {
      const raw = tokenUnits(price, asset);
      if (raw === undefined) continue;
      lines.push(
        `${tool}: ${price.price} = ${formatTokenUnits(raw, asset.decimals)} ${asset.symbol} (${raw} raw) at ${asset.tokensPerUsd} tokens/USD`,
      );
    }
  }
  return lines;
}

/**
 * Startup warnings for tools priced below the gas one settlement costs
 * (EXPECTED_SETTLE_FEE_MOTES_BY_STYLE), for every asset that a facilitator
 * other than the hosted one settles: that facilitator's fee payer, on the
 * seller's side, pays the gas (the hosted facilitator pays its own). A price
 * is valued in CSPR at the tokensPerUsd of the official Wrapped CSPR (one
 * WCSPR is one CSPR): the asset itself, or else a Wrapped CSPR asset of the
 * same config. Without one there is no CSPR price to compare with, and on
 * casper:casper a note gives the gas instead.
 */
export function settleFeeWarnings(cfg: Pick<CascetConfig, "network" | "assets" | "facilitators" | "pricing">): string[] {
  const warnings: string[] = [];
  const wcsprAsset = cfg.assets.find(asset => isOfficialWcspr(cfg.network, asset.packageHash));
  for (const asset of cfg.assets) {
    if (isHostedFacilitatorUrl(facilitatorFor(cfg, asset).url)) continue;
    const prices = configuredPrices(cfg).filter(({ price }) => assetsForPrice(cfg, price).some(accepted => accepted.id === asset.id));
    if (prices.length === 0) continue;
    const feeMotes = BigInt(EXPECTED_SETTLE_FEE_MOTES_BY_STYLE[asset.authorization]);
    const fee = `about ${formatTokenUnits(feeMotes, CSPR_DECIMALS)} CSPR`;
    const payer = `the fee payer of facilitator "${asset.facilitator}" (not the hosted one)`;
    const rate = isOfficialWcspr(cfg.network, asset.packageHash) ? asset : wcsprAsset;
    if (rate === undefined) {
      if (cfg.network === NETWORK_CASPER_MAINNET) {
        warnings.push(
          `NOTE: settling a payment in asset "${asset.id}" costs ${payer} ${fee} of gas; no Wrapped CSPR asset in this config ` +
            "gives a CSPR price to compare the tool prices with, so check them by hand.",
        );
      }
      continue;
    }
    const cheap = prices.filter(({ price }) => motesAt(price, rate) < feeMotes);
    if (cheap.length === 0) continue;
    const feeUsd = formatUsd(Number(feeMotes) / 10 ** CSPR_DECIMALS / rate.tokensPerUsd);
    warnings.push(
      `WARNING: ${listPrices(cheap)} ${cheap.length === 1 ? "costs" : "cost"} less than settling a payment in asset "${asset.id}" ` +
        `costs in gas: ${fee} (${feeUsd} at ${rate.tokensPerUsd} WCSPR per USD), paid by ${payer}; ` +
        `raise ${cheap.length === 1 ? "that price" : "those prices"}, or each paid call costs more than it earns.`,
    );
  }
  return warnings;
}

/** `price` in motes at the rate of `wcspr` (one WCSPR is one CSPR); 0 when it rounds to nothing. */
function motesAt(price: ToolPrice, wcspr: ResolvedAsset): bigint {
  const raw = tokenUnits(price, wcspr) ?? 0n;
  const shift = CSPR_DECIMALS - wcspr.decimals;
  return shift >= 0 ? raw * 10n ** BigInt(shift) : raw / 10n ** BigInt(-shift);
}

/** A US dollar amount to two significant digits, without an exponent: 0.0024957 is "$0.0025". */
function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US", { maximumSignificantDigits: 2, useGrouping: false })}`;
}

/** "a ($0.001)", "a ($0.001) and b ($0.002)", "a ($0.001), b ($0.002) and 3 more". */
function listPrices(prices: ConfiguredPrice[], max = 5): string {
  const named = prices.slice(0, max).map(({ tool, price }) => `${tool} (${price.price})`);
  const more = prices.length - named.length;
  if (more > 0) return `${named.join(", ")} and ${more} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : (named[0] ?? "");
}
