/**
 * Where the /connect form starts: a reviewed preset of lib/gateways/registry.ts, or the values an untrusted link
 * carries. Nothing a link carries can select mainnet or skip the notice that asks the visitor to check them.
 */
import { CONNECT_PRESETS, getConnectPreset, PUBLIC_TEST_PRESET_ID, type ConnectPreset } from "../gateways/registry";
import { rawToTokens } from "./amounts";
import { connectNetworkOf, type ConnectNetwork } from "./config";

/**
 * What a /connect link may prefill (the setup form on /sell hands its seller,
 * token, highest price and a session limit over this way). A link is untrusted input: the page shows which fields
 * it filled in until the user has looked at them. The network is never taken
 * from a link: the page always starts on testnet, and mainnet takes a click.
 */
export interface ConnectPrefill {
  gatewayUrl: string;
  sellers: string[];
  assets: string[];
  /** Only a valid 0-18 value; otherwise null and the page keeps its default. */
  decimals: string | null;
  perCall: string;
  session: string;
  /** The link asked for mainnet (ignored; the notice says so). */
  requestedMainnet: boolean;
  /** Names of the fields the link filled in, for the "verify before copying" notice. */
  applied: string[];
  /** The same fields as form keys, so the page knows when the user has touched one of them. */
  appliedFields: PrefillField[];
}

export type PrefillField = "gatewayUrl" | "sellers" | "assets" | "decimals" | "perCall" | "session";

const splitEntries = (v: string): string[] => [...new Set(v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

export function readConnectPrefill(params: { get(name: string): string | null } | null): ConnectPrefill {
  const get = (k: string): string => params?.get(k)?.trim() ?? "";
  const gatewayUrl = get("gateway");
  const sellers = splitEntries(get("seller"));
  const assets = splitEntries(get("asset"));
  const decimals = /^\d{1,2}$/.test(get("decimals")) && Number(get("decimals")) <= 18 ? get("decimals") : null;
  const perCall = get("perCall");
  const session = get("session");
  const filled: Array<[PrefillField, string] | false> = [
    Boolean(gatewayUrl) && ["gatewayUrl", "gateway URL"],
    sellers.length > 0 && ["sellers", sellers.length > 1 ? "sellers" : "seller"],
    assets.length > 0 && ["assets", assets.length > 1 ? "tokens" : "token"],
    decimals !== null && ["decimals", "token decimals"],
    Boolean(perCall) && ["perCall", "per-call cap"],
    Boolean(session) && ["session", "session cap"],
  ];
  const applied = filled.filter((x): x is [PrefillField, string] => Boolean(x));
  return {
    gatewayUrl,
    sellers,
    assets,
    decimals,
    perCall,
    session,
    requestedMainnet: get("network") === "mainnet",
    applied: applied.map(([, label]) => label),
    appliedFields: applied.map(([field]) => field),
  };
}

// ── Where the form starts: reviewed presets and untrusted links ──────────

/** The per-gateway fields of the /connect form, as its inputs hold them: whole tokens, one entry per line. */
export interface LimitValues {
  gatewayUrl: string;
  network: ConnectNetwork;
  sellers: string;
  assets: string;
  decimals: string;
  perCall: string;
  session: string;
}

/** The "Another gateway" tab before anything is typed: testnet, nobody allowed yet. */
export const EMPTY_LIMITS: Readonly<LimitValues> = {
  gatewayUrl: "",
  network: "testnet",
  sellers: "",
  assets: "",
  decimals: "9",
  perCall: "",
  session: "",
};

/**
 * The form values of a reviewed preset (lib/gateways/registry.ts): its gateway, seller
 * accounts, token and both limits in whole tokens. Null for a preset that is
 * not on testnet: a preset never selects mainnet.
 */
export function presetLimitValues(preset: ConnectPreset): LimitValues | null {
  if (connectNetworkOf(preset.network) !== "testnet") return null;
  return {
    gatewayUrl: preset.gatewayUrl,
    network: "testnet",
    sellers: preset.allowedPayTo.join("\n"),
    assets: preset.allowedAssets.join("\n"),
    decimals: String(preset.decimals),
    perCall: rawToTokens(preset.maxPerCallRaw, preset.decimals),
    session: rawToTokens(preset.maxSessionRaw, preset.decimals),
  };
}

/** The form values a link filled in: untrusted, so the page warns until the user has checked them. Always testnet. */
export function prefillLimitValues(p: ConnectPrefill): LimitValues {
  return {
    gatewayUrl: p.gatewayUrl,
    network: "testnet",
    sellers: p.sellers.join("\n"),
    assets: p.assets.join("\n"),
    decimals: p.decimals ?? EMPTY_LIMITS.decimals,
    perCall: p.perCall,
    session: p.session,
  };
}

/** The gateway tabs: "listed" is the preset's gateway, "other" any gateway by URL. */
export type GatewayTab = "listed" | "other";

/** How /connect opens for the query of its URL. */
export interface ConnectStart {
  /** The reviewed preset of the first gateway tab. */
  preset: ConnectPreset;
  /** Its values, filled in without the "Prefilled from the link you opened" warning. */
  listed: LimitValues;
  /** The "Another gateway" tab: what a link filled in (untrusted, shown with the warning), or empty. */
  other: LimitValues;
  /** The tab that opens: "other" only when a link filled in fields. */
  tab: GatewayTab;
  prefill: ConnectPrefill;
}

/**
 * Read /connect's query. `?preset=<id>` names a reviewed preset for the first
 * tab, which is also what opens without one: the public test gateway with every
 * limit filled in and no warning. An unknown id is ignored. Every other
 * parameter is untrusted: it fills in the "Another gateway" tab, which then
 * opens first, under the warning. Nothing selects mainnet, network=mainnet
 * included.
 */
export function readConnectStart(params: { get(name: string): string | null } | null): ConnectStart {
  const prefill = readConnectPrefill(params);
  const requested = getConnectPreset(params?.get("preset"));
  const requestedValues = requested ? presetLimitValues(requested) : null;
  const preset = requested && requestedValues ? requested : CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  const listed = requestedValues ?? presetLimitValues(preset) ?? { ...EMPTY_LIMITS };
  const fromLink = prefill.applied.length > 0;
  return {
    preset,
    listed,
    other: fromLink ? prefillLimitValues(prefill) : { ...EMPTY_LIMITS },
    tab: fromLink ? "other" : "listed",
    prefill,
  };
}
