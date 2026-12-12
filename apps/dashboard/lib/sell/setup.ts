/**
 * The logic of the /sell "Set it up yourself (testnet)" form
 * (components/pages/sell/build-wizard), kept pure so lib/sell/setup.test.ts can
 * check it:
 *
 * - the token each settlement setup fills in, labelled as lib/gateways/registry.ts
 *   names it: CasCet's own token is "CX402 (CasCet test token)", never WCSPR;
 * - the tokens per US dollar the public test gateway's live prices imply
 *   (lib/gateways/prices.ts), with their date, instead of a fixed 50;
 * - the buyer link, built from the seller's public https URL instead of
 *   localhost;
 * - the cascet.config.json the form writes.
 *
 * Beside it: setup-tools.ts (the tool rows and their prices), setup-check.ts
 * (what is wrong with the form) and setup-commands.ts (the commands that run it).
 */
import {
  DEFAULT_FACILITATOR_URL,
  DEFAULT_GATEWAY_PORT,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  NETWORK_CASPER_TESTNET,
  normalizeOrigin,
} from "@cascet/core";
import { rawToTokens } from "../connect/amounts";
import type { GatewayPrices } from "../gateways/prices";
import { PUBLIC_TEST_GATEWAY, type GatewayAsset } from "../gateways/registry";

/** Who settles the payments: CasCet's self-hosted facilitator, or the hosted CSPR.cloud one. */
export type Settlement = "self-hosted" | "hosted";

/** A token the form fills in for a settlement setup. */
export interface SetupToken {
  /** "hash-" + 64 hex, as cascet.config.json writes it. */
  packageHash: string;
  /** The token's on-chain name: the EIP-712 domain name buyers sign over. */
  name: string;
  /** Display symbol (receipts, the 402's `extra`). */
  symbol: string;
  decimals: string;
  /** How this site names the token (TOKEN_LABELS of lib/gateways/registry.ts). */
  label: string;
}

function registryAsset(issuer: GatewayAsset["issuer"]): GatewayAsset {
  const asset = PUBLIC_TEST_GATEWAY.assets.find((a) => a.issuer === issuer);
  if (!asset) throw new Error(`the public test gateway lists no "${issuer}" token`);
  return asset;
}

const CX402 = registryAsset("cascet-test");
const TEST_WCSPR = registryAsset("official");

/** Bare package hash of CX402, CasCet's test token on Casper testnet. */
export const CX402_HASH = CX402.hash;

/**
 * The token each setup fills in. The names are the tokens' on-chain names, as
 * the public test gateway's discovery document signs them (lib/fixtures/).
 */
export const SETUP_TOKENS: Readonly<Record<Settlement, SetupToken>> = {
  // CX402's transfer_with_authorization takes `amount`, so only CasCet's self-hosted facilitator settles it.
  "self-hosted": {
    packageHash: `hash-${CX402.hash}`,
    name: "CasCet X402 Token",
    symbol: CX402.symbol,
    decimals: String(CX402.decimals),
    label: CX402.label,
  },
  // The official Wrapped CSPR on testnet takes `value` (CEP-3009): the only kind the hosted facilitator settles.
  hosted: {
    packageHash: `hash-${TEST_WCSPR.hash}`,
    name: "Wrapped CSPR",
    symbol: TEST_WCSPR.symbol,
    decimals: String(TEST_WCSPR.decimals),
    label: TEST_WCSPR.label,
  },
};

/** The facilitator each setup settles through. */
export const FACILITATOR_URLS: Readonly<Record<Settlement, string>> = {
  "self-hosted": DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  hosted: DEFAULT_FACILITATOR_URL,
};

/**
 * A public Casper testnet node, written as `settlement.nodeUrl` in the hosted
 * setup (as in examples/wrap-third-party/cascet.wcspr.config.json). With it the
 * gateway checks each payment on-chain (unused nonce, balance, token) before
 * the hosted facilitator verifies it; without it a payment whose nonce was
 * already used runs the tool and its settlement reverts.
 */
export const TESTNET_NODE_URL = "https://node.testnet.casper.network/rpc";

// ── Live rates ───────────────────────────────────────────────────────────

/** Tokens per US dollar that the public test gateway's live prices imply. */
export interface LiveRates {
  /** When the gateway produced those prices (ISO 8601): the date of the rates. */
  asOf: string;
  /** Whole tokens per US dollar, by bare package hash ("585"). */
  tokensPerUsd: Readonly<Record<string, string>>;
}

/**
 * The rate of each token from a gateway's prices: the first listed tool with a
 * USD price gives it. Null when the prices are missing or carry no USD price
 * (the /pricing document could not be read).
 */
export function liveRatesOf(prices: GatewayPrices | null): LiveRates | null {
  if (!prices) return null;
  const tokensPerUsd: Record<string, string> = {};
  for (const tool of prices.tools) {
    if (!tool.listed) continue;
    for (const price of tool.prices) {
      if (price.perUsd === null || Object.hasOwn(tokensPerUsd, price.asset)) continue;
      if (readTokensPerUsd(price.perUsd) !== null) tokensPerUsd[price.asset] = price.perUsd;
    }
  }
  return Object.keys(tokensPerUsd).length > 0 ? { asOf: prices.asOf, tokensPerUsd } : null;
}

/** The live rate of a token (bare or "hash-" package hash), or null. */
export function liveRateFor(rates: LiveRates | null, packageHash: string): string | null {
  if (!rates) return null;
  const bare = packageHash.trim().toLowerCase().replace(/^hash-/, "");
  return Object.hasOwn(rates.tokensPerUsd, bare) ? rates.tokensPerUsd[bare]! : null;
}

/**
 * A tokensPerUsd the gateway accepts and converts exactly: a positive plain
 * decimal ("585", "0.5"). Null for anything else, including a blank field.
 */
export function readTokensPerUsd(input: string): number | null {
  const text = input.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  // usdPriceToTokenUnits reads the number back as text: "1e-7" would not convert.
  return value > 0 && Number.isFinite(value) && /^\d+(\.\d+)?$/.test(String(value)) ? value : null;
}

// ── Public URL and the buyer link ────────────────────────────────────────

/**
 * Why a public URL is refused, as a code: the sell dictionary of each language holds its text
 * (keyed by this code). `reason` keeps the English sentence for callers that have no dictionary.
 */
export type PublicUrlIssue = "empty" | "notOrigin" | "notHttps";

export type PublicUrl =
  | { ok: true; origin: string }
  | { ok: false; empty: boolean; code: PublicUrlIssue; reason: string };

/**
 * The gateway's public origin, as buyers reach it: https, with no path. It
 * becomes `publicUrl` in the config and the gateway of the buyer link.
 */
export function readPublicUrl(input: string): PublicUrl {
  const value = input.trim();
  if (!value) return { ok: false, empty: true, code: "empty", reason: "add the https address buyers reach your gateway at" };
  const origin = normalizeOrigin(value);
  if (!origin) return { ok: false, empty: false, code: "notOrigin", reason: "an https address with no path, such as https://mcp.example.com" };
  // cascet connect talks to a remote gateway only over TLS.
  if (!origin.startsWith("https://")) return { ok: false, empty: false, code: "notHttps", reason: "buyers reach a remote gateway only over https" };
  return { ok: true, origin };
}

export interface BuyerLinkInput {
  publicUrl: string;
  /** The seller's account hash ("00" + 64 hex), once resolved. */
  payTo: string | null;
  /** Bare package hash of the token, once valid. */
  assetHash: string | null;
  /** The highest per-call price in raw units, the buyer's per-call cap. */
  perCallRaw: bigint | null;
  decimals: number;
}

/**
 * The session limit the buyer link suggests: this many calls at the highest
 * price. cascet connect does not start without a session limit, so the link
 * fills one in; the buyer checks it like every other value of the link.
 */
export const BUYER_SESSION_CALLS = 10n;

/**
 * The /connect link that sets up a buyer for this gateway (its seller, token,
 * highest price, and a session limit of BUYER_SESSION_CALLS calls at that
 * price filled in), or null without a valid public https URL. /connect treats
 * these values as untrusted and asks the buyer to check them.
 */
export function buyerSetupHref(o: BuyerLinkInput): string | null {
  const url = readPublicUrl(o.publicUrl);
  if (!url.ok) return null;
  const query = new URLSearchParams({ gateway: `${url.origin}/mcp` });
  if (o.payTo) query.set("seller", o.payTo);
  if (o.assetHash) query.set("asset", o.assetHash);
  if (o.perCallRaw !== null) {
    query.set("perCall", rawToTokens(o.perCallRaw, o.decimals));
    query.set("session", rawToTokens(o.perCallRaw * BUYER_SESSION_CALLS, o.decimals));
    query.set("decimals", String(o.decimals));
  }
  return `/connect?${query.toString()}`;
}

// ── The form and the config it writes ────────────────────────────────────

export interface ToolRow {
  name: string;
  price: string;
  description: string;
}

export interface SetupForm {
  name: string;
  upstreamKind: "stdio" | "http";
  command: string;
  args: string;
  url: string;
  payTo: string;
  port: string;
  publicUrl: string;
  settlement: Settlement;
  assetPackageHash: string;
  assetName: string;
  assetSymbol: string;
  assetDecimals: string;
  tokensPerUsd: string;
  facilitatorUrl: string;
  facilitatorApiKey: string;
  defaultPrice: string;
  freeTools: string;
  tools: ToolRow[];
}

type SettlementFields = Pick<
  SetupForm,
  "settlement" | "assetPackageHash" | "assetName" | "assetSymbol" | "assetDecimals" | "tokensPerUsd" | "facilitatorUrl"
>;

/** What choosing a setup fills in: its token, that token's live rate (blank without one) and its facilitator. */
export function settlementPreset(settlement: Settlement, rates: LiveRates | null): SettlementFields {
  const token = SETUP_TOKENS[settlement];
  return {
    settlement,
    assetPackageHash: token.packageHash,
    assetName: token.name,
    assetSymbol: token.symbol,
    assetDecimals: token.decimals,
    tokensPerUsd: liveRateFor(rates, token.packageHash) ?? "",
    facilitatorUrl: FACILITATOR_URLS[settlement],
  };
}

/** The form as it opens: the self-hosted setup, until a hosted testnet settlement has been re-run. */
export function initialSetupForm(rates: LiveRates | null): SetupForm {
  return {
    name: "my-paid-mcp",
    upstreamKind: "stdio",
    command: "node",
    args: "./my-mcp-server.js",
    url: "http://localhost:8000/mcp",
    payTo: "",
    port: String(DEFAULT_GATEWAY_PORT),
    publicUrl: "",
    ...settlementPreset("self-hosted", rates),
    facilitatorApiKey: "",
    defaultPrice: "",
    freeTools: "",
    tools: [{ name: "my_tool", price: "$0.01", description: "example priced tool" }],
  };
}

/** Example values the form's inputs show while empty: code, the same in every language. */
export const SETUP_EXAMPLES = {
  name: "my-paid-mcp",
  command: "node",
  args: "./server.js",
  url: "http://localhost:8000/mcp",
  publicUrl: "https://mcp.example.com",
  assetHash: "hash-…",
  rate: "585",
  toolName: "tool_name",
  price: "$0.01",
  freeTools: "ping, list_assets",
  defaultPrice: "$0.005",
} as const;

/** A comma- or space-separated list, deduplicated. */
export const splitList = (s: string): string[] => [...new Set(s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

/**
 * The cascet.config.json of a form. `payTo` and `assetHash` are the resolved
 * values (the account hash and the bare package hash), null until valid.
 * tokensPerUsd is always written, as null when the field is not a valid rate:
 * left out, the gateway would silently use 50 tokens per dollar. The hosted
 * setup also names a testnet node for the gateway's on-chain checks.
 */
export function sellerConfig(form: SetupForm, resolved: { payTo: string | null; assetHash: string | null }): Record<string, unknown> {
  const upstream =
    form.upstreamKind === "http"
      ? { type: "http", url: form.url.trim() }
      : { type: "stdio", command: form.command.trim(), args: form.args.trim() ? form.args.trim().split(/\s+/) : [] };
  const tools: Record<string, { price: string; description?: string }> = {};
  for (const tool of form.tools) {
    if (!tool.name.trim()) continue;
    tools[tool.name.trim()] = { price: tool.price.trim(), ...(tool.description.trim() ? { description: tool.description.trim() } : {}) };
  }
  const freeTools = splitList(form.freeTools);
  const publicUrl = readPublicUrl(form.publicUrl);
  return {
    name: form.name.trim(),
    upstream,
    network: NETWORK_CASPER_TESTNET,
    payTo: resolved.payTo ?? "",
    asset: {
      packageHash: resolved.assetHash ? `hash-${resolved.assetHash}` : form.assetPackageHash.trim(),
      name: form.assetName.trim(),
      symbol: form.assetSymbol.trim(),
      decimals: Number(form.assetDecimals || "9"),
      version: "1",
      tokensPerUsd: readTokensPerUsd(form.tokensPerUsd),
    },
    facilitator: {
      url: form.facilitatorUrl.trim(),
      ...(form.facilitatorApiKey.trim() ? { apiKey: form.facilitatorApiKey.trim() } : {}),
    },
    pricing: {
      ...(form.defaultPrice.trim() ? { default: { price: form.defaultPrice.trim() } } : {}),
      tools,
      ...(freeTools.length ? { freeTools } : {}),
    },
    ...(form.settlement === "hosted" ? { settlement: { nodeUrl: TESTNET_NODE_URL } } : {}),
    port: Number(form.port || DEFAULT_GATEWAY_PORT),
    ...(publicUrl.ok ? { publicUrl: publicUrl.origin } : {}),
  };
}
