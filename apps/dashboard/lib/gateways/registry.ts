/**
 * The reviewed registry of the gateways this site lists, and the /connect
 * presets built from it. It is the only source of gateway names, operators,
 * tool descriptions and token labels on the site. From a gateway itself the
 * site shows only checked prices, token symbols, decimals and check results
 * (lib/gateways/prices.ts, lib/status/check.ts), never its names or descriptions.
 *
 * Every value was checked by hand against the gateway's live
 * /.well-known/x402.json on 2026-12-11 (copy: lib/fixtures/), and the fee
 * payer against the gateway's settlements on chain. Add or change a gateway
 * only after the same checks, and only with its operator's OK.
 * Plain data with no imports: server and client components can both use it.
 */

/** CAIP-2 ids of the Casper networks. */
export type CasperNetwork = "casper:casper-test" | "casper:casper";

export const NETWORK_LABELS: Readonly<Record<CasperNetwork, string>> = {
  "casper:casper-test": "Casper testnet",
  "casper:casper": "Casper mainnet",
};

/**
 * The official Wrapped CSPR (WCSPR) contract package on each network, bare hex.
 * "WCSPR" and "Wrapped CSPR" on this site mean only these tokens, never CasCet's own.
 */
export const OFFICIAL_WCSPR: Readonly<Record<CasperNetwork, string>> = {
  "casper:casper-test": "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
  "casper:casper": "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
};

/** How the site names tokens. */
export const TOKEN_LABELS = {
  wcsprTestnet: "Wrapped CSPR (official, testnet)",
  wcsprMainnet: "Wrapped CSPR (official)",
  cx402: "CX402 (CasCet test token)",
} as const;

export interface GatewayAsset {
  /** CEP-18 contract package hash: bare, lowercase, 64 hex. */
  hash: string;
  /** The token's name on this site (TOKEN_LABELS). */
  label: string;
  /** Ticker, as the gateway reports it in its discovery document. */
  symbol: string;
  /** Decimals of the token: 9 means 1 token = 1000000000 raw units. */
  decimals: number;
  /** "official": Wrapped CSPR. "cascet-test": CasCet's own test token, which has no value. */
  issuer: "official" | "cascet-test";
}

export interface GatewayTool {
  /** The MCP tool name: an identifier, shown in code style. */
  id: string;
  /** One plain line for people, reviewed (taken from the tool server's source). */
  description: string;
}

/**
 * Who pays the Casper network fee of each settle of a gateway's payments, for
 * the live fee-payer check (lib/status/check.ts). "account": the fee payer of the
 * facilitator that settles them is known, and its balance is read directly.
 * "facilitator": a hosted facilitator names its fee payers in GET <url>/supported.
 */
export type GatewayFeePayer =
  | {
      kind: "account";
      /** The facilitator that settles the gateway's payments, as the site names it. */
      facilitator: string;
      /** Its fee payer's public key: lowercase hex, "01" + 64 (Ed25519) or "02" + 66 (secp256k1). */
      publicKey: string;
    }
  | {
      kind: "facilitator";
      /** The facilitator that settles the gateway's payments, as the site names it. */
      facilitator: string;
      /** The facilitator's base URL. */
      url: string;
    };

export interface Gateway {
  /** Stable id. Also the id of the gateway's card on /tools, so /tools#<id> scrolls to it. */
  id: string;
  name: string;
  /** Who runs it. */
  operator: string;
  network: CasperNetwork;
  /** Streamable HTTP MCP endpoint: what `cascet connect` is pointed at. */
  mcpUrl: string;
  /** x402 discovery document: the price of each tool in each accepted token. */
  discoveryUrl: string;
  /** The seller account every payment goes to: "00" + 64 hex account hash (CASCET_ALLOWED_PAYTO form). */
  payTo: string;
  /** Accepted tokens, in the gateway's order (an x402 buyer takes the first one it can pay). */
  assets: readonly GatewayAsset[];
  /** Paid tools. */
  tools: readonly GatewayTool[];
  /** Who pays the network fee of each settle. Taken from the gateway's settlements on chain, not from the gateway. */
  feePayer: GatewayFeePayer;
}

/** CasCet's public gateway on Casper testnet, listed in the MCP Registry. Paid in test tokens with no value. */
export const PUBLIC_TEST_GATEWAY: Gateway = {
  id: "public-test-gateway",
  name: "CasCet public test gateway",
  operator: "CasCet",
  network: "casper:casper-test",
  mcpUrl: "https://cascet.mericcintosun.com/mcp",
  discoveryUrl: "https://cascet.mericcintosun.com/.well-known/x402.json",
  payTo: "005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107",
  assets: [
    {
      hash: "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
      label: TOKEN_LABELS.wcsprTestnet,
      symbol: "WCSPR",
      decimals: 9,
      issuer: "official",
    },
    {
      hash: "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3",
      label: TOKEN_LABELS.cx402,
      symbol: "CX402",
      decimals: 9,
      issuer: "cascet-test",
    },
  ],
  tools: [
    { id: "get_cspr_market_data", description: "Live CSPR price in US dollars, with 24-hour volume and price change" },
    { id: "get_rwa_price", description: "Price of tokenized gold (PAXG) or US treasuries (OUSG)" },
    // What the tool returns (servers/casper-defi-data/src/server.ts): two rows, native and liquid staking.
    // Its own MCP description still promises "DEX LP estimates"; that is fixed at the next gateway deploy.
    { id: "get_defi_yields", description: "Yields on Casper: native staking and liquid staking (stCSPR)" },
  ],
  // The facilitator that settles both tokens for this gateway. The account is the
  // initiator of its Wrapped CSPR settles on chain: 2c41d4b8… (2026-11-20) and
  // 11ac5e9d… (2026-11-23); see docs/onchain.md.
  feePayer: {
    kind: "account",
    facilitator: "CasCet's self-hosted facilitator",
    publicKey: "0126065e53ea62cb513c3d8712d0ced9a65424bbc5b277569f86dc76e3b34ab08c",
  },
};

/** Every listed gateway, in display order. */
export const GATEWAYS: readonly Gateway[] = [PUBLIC_TEST_GATEWAY];

/** The registry entry with this id, or undefined. */
export function getGateway(id: string): Gateway | undefined {
  return GATEWAYS.find((g) => g.id === id);
}

/** The listed gateways on one network, in display order (empty for mainnet today). */
export function gatewaysOn(network: CasperNetwork): Gateway[] {
  return GATEWAYS.filter((g) => g.network === network);
}

// ── /connect presets ─────────────────────────────────────────────────────

/** Ids /connect accepts in ?preset=. */
export type ConnectPresetId = "public-test";
export const PUBLIC_TEST_PRESET_ID: ConnectPresetId = "public-test";

/** A reviewed /connect setup for one registry gateway: every `cascet connect` limit filled in. */
export interface ConnectPreset {
  id: ConnectPresetId;
  /** The registry gateway it is for. */
  gatewayId: string;
  /** The gateway's MCP URL (the argument of `cascet connect`). */
  gatewayUrl: string;
  /** CASCET_NETWORK. A preset never selects mainnet: this is always testnet today. */
  network: CasperNetwork;
  /** CASCET_ALLOWED_PAYTO: "00" + 64 hex account hashes. */
  allowedPayTo: readonly string[];
  /** CASCET_ALLOWED_ASSETS: bare 64-hex package hashes. One token, so the session cap bounds the total. */
  allowedAssets: readonly string[];
  /** Decimals of the allowed token, to show the caps in whole tokens. */
  decimals: number;
  /** CASCET_MAX_PER_CALL, raw units: 1 WCSPR, below every price of the gateway, so the first call is refused. */
  maxPerCallRaw: string;
  /** CASCET_MAX_SESSION, raw units: 60 WCSPR. */
  maxSessionRaw: string;
}

export const CONNECT_PRESETS: Readonly<Record<ConnectPresetId, ConnectPreset>> = {
  "public-test": {
    id: "public-test",
    gatewayId: PUBLIC_TEST_GATEWAY.id,
    gatewayUrl: PUBLIC_TEST_GATEWAY.mcpUrl,
    network: PUBLIC_TEST_GATEWAY.network,
    allowedPayTo: [PUBLIC_TEST_GATEWAY.payTo],
    allowedAssets: [OFFICIAL_WCSPR["casper:casper-test"]],
    decimals: 9,
    maxPerCallRaw: "1000000000",
    maxSessionRaw: "60000000000",
  },
};

/**
 * The preset for a ?preset= value, or null for anything that is not a known id
 * (including "constructor" and other Object.prototype names).
 */
export function getConnectPreset(id: string | null | undefined): ConnectPreset | null {
  return typeof id === "string" && Object.hasOwn(CONNECT_PRESETS, id) ? CONNECT_PRESETS[id as ConnectPresetId] : null;
}

/** The /connect link that opens a preset, e.g. "/connect?preset=public-test". */
export function connectPresetHref(id: ConnectPresetId): string {
  return `/connect?preset=${encodeURIComponent(id)}`;
}
