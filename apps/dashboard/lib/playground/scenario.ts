/**
 * The sample world of the limits playground (components/pages/home/playground): three sellers, two tokens, six
 * calls an agent can make, and the limits the playground starts with. The three public test tools keep their real
 * names and their live prices (lib/gateway-prices.ts, with the prices of lib/fixtures as a fallback); everything
 * else is made up.
 *
 * Honesty rule (design-v5.md): a simulation never shows anything that looks like a real account, token,
 * transaction hash or balance. The payees and token hashes below are visibly synthetic, one byte repeated;
 * scenario.test.ts checks that none of them is a key or hash of lib/gateways.ts.
 *
 * Plain data and pure functions: the page builds the scenario on the server and passes it to the client component,
 * which calls simLimits/parseLimitAmount as the visitor moves the controls.
 */
import type { GatewayPrices } from "../gateway-prices";
import { formatUnits } from "../gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "../gateways";
import type { SimLimits } from "./policy-sim";

export type SimSellerId = "data" | "research" | "lookalike";
export type SimTokenId = "wcspr" | "cx402";

/** Both tokens have 9 decimals: 1 token = 1000000000 raw units. */
export const SIM_DECIMALS = 9;

/** The sample sellers. Synthetic payees: "00" + one byte repeated. */
export const SIM_SELLERS: Readonly<Record<SimSellerId, { payTo: string }>> = {
  data: { payTo: `00${"da".repeat(32)}` },
  research: { payTo: `00${"5e".repeat(32)}` },
  lookalike: { payTo: `00${"ee".repeat(32)}` },
};
/** The order the playground lists the sellers in. */
export const SIM_SELLER_IDS: readonly SimSellerId[] = ["data", "research", "lookalike"];

/** The sample tokens with the symbols the page shows. Synthetic package hashes: one byte repeated. */
export const SIM_TOKENS: Readonly<Record<SimTokenId, { hash: string; symbol: "WCSPR" | "CX402" }>> = {
  wcspr: { hash: "a1".repeat(32), symbol: "WCSPR" },
  cx402: { hash: "c4".repeat(32), symbol: "CX402" },
};
/** The order the playground lists the tokens in. */
export const SIM_TOKEN_IDS: readonly SimTokenId[] = ["wcspr", "cx402"];

export interface PlaygroundCall {
  /** Stable id of the sample call (React key). */
  id: string;
  /** The MCP tool the agent calls (shown in code style, lang="en"). */
  toolId: string;
  sellerId: SimSellerId;
  tokenId: SimTokenId;
  /** The price the tool's 402 asks, in raw units. */
  amountRaw: string;
  /** The same price in whole tokens ("5.85"). */
  amount: string;
  /** US dollars per call when the gateway says so ("0.01"), else null. */
  usd: string | null;
  /** True when the price was read from the live gateway; false for a made-up call or a fallback price. */
  live: boolean;
}

export interface PlaygroundDefaults {
  payTo: SimSellerId[];
  tokens: SimTokenId[];
  /** Whole tokens; the sliders work in whole tokens. */
  perCall: string;
  perSession: string;
}

export interface PlaygroundScenario {
  decimals: number;
  calls: PlaygroundCall[];
  defaults: PlaygroundDefaults;
  /** When the live prices were read (ISO 8601), or null when the fallback prices are shown. */
  pricesAsOf: string | null;
}

/**
 * The starting limits. With them every limit refuses one sample call: the CX402 call (token), the 20 WCSPR report
 * (per call), the look-alike seller (payee), and the fourth paid WCSPR call of a session (5.85 + 11.7 + 11.7 =
 * 29.25 of 30).
 */
export const PLAYGROUND_DEFAULTS: Readonly<PlaygroundDefaults> = {
  payTo: ["data", "research"],
  tokens: ["wcspr"],
  perCall: "12",
  perSession: "30",
};

/** Prices when the gateway cannot be read: lib/fixtures/public-test-gateway.*.json of 2026-12-11 (pinned by a test). */
const FALLBACK: Readonly<Record<string, Readonly<Record<SimTokenId | "usd", string>>>> = {
  get_cspr_market_data: { wcspr: "5850000000", cx402: "500000000", usd: "0.01" },
  get_rwa_price: { wcspr: "11700000000", cx402: "1000000000", usd: "0.02" },
  get_defi_yields: { wcspr: "11700000000", cx402: "1000000000", usd: "0.02" },
};

const WHOLE_AMOUNT = /^(\d{1,30})(?:\.(\d+))?$/;

/** "12.5" whole tokens → "12500000000" raw units. Throws on anything but a plain non-negative decimal. */
export function toRawUnits(whole: string, decimals: number = SIM_DECIMALS): string {
  const match = WHOLE_AMOUNT.exec(whole.trim());
  if (!match) throw new Error(`not a token amount: ${JSON.stringify(whole)}`);
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) throw new Error(`more than ${decimals} decimals: ${JSON.stringify(whole)}`);
  return `${match[1]}${fraction.padEnd(decimals, "0")}`.replace(/^0+(?=\d)/, "");
}

/** "12500000000" raw units → "12.5" whole tokens. */
export function toWholeUnits(raw: string | bigint, decimals: number = SIM_DECIMALS): string {
  return formatUnits(raw, decimals);
}

/**
 * A budget the visitor typed, in whole tokens → raw units, or null when it is not a usable budget (not a number,
 * too many decimals, or zero: the bridge does not start with a zero budget, and neither does the simulation).
 */
export function parseLimitAmount(text: string): string | null {
  try {
    const raw = toRawUnits(text);
    return BigInt(raw) > 0n ? raw : null;
  } catch {
    return null;
  }
}

/**
 * The limits as the simulator reads them, from the playground's controls: whole tokens, null = switched off.
 * perCall and perSession must be budgets above zero (check them with parseLimitAmount first); an empty payee or
 * token list refuses every call, as an allowlist with nothing on it would.
 */
export function simLimits(input: {
  payTo: readonly SimSellerId[] | null;
  tokens: readonly SimTokenId[] | null;
  perCall: string | null;
  perSession: string | null;
}): SimLimits {
  return {
    allowedPayTo: input.payTo === null ? null : input.payTo.map((id) => SIM_SELLERS[id].payTo),
    allowedAssets: input.tokens === null ? null : input.tokens.map((id) => SIM_TOKENS[id].hash),
    maxPerCallRaw: input.perCall === null ? null : toRawUnits(input.perCall),
    maxSessionRaw: input.perSession === null ? null : toRawUnits(input.perSession),
  };
}

/** The live price of a public test tool in one token, or null when `prices` does not have it. */
function livePrice(prices: GatewayPrices | null, toolId: string, tokenId: SimTokenId) {
  if (!prices || prices.gatewayId !== PUBLIC_TEST_GATEWAY.id) return null;
  const asset = PUBLIC_TEST_GATEWAY.assets.find((a) => a.symbol === SIM_TOKENS[tokenId].symbol);
  const tool = prices.tools.find((t) => t.toolId === toolId && t.listed);
  const price = asset && tool ? tool.prices.find((p) => p.asset === asset.hash && p.decimals === SIM_DECIMALS) : undefined;
  return tool && price ? { amountRaw: price.amountRaw, usd: tool.usd } : null;
}

/** The playground's world, with the public test tools at their live prices when `prices` could be read. */
export function playgroundScenario(prices: GatewayPrices | null): PlaygroundScenario {
  const testTool = (id: string, toolId: string, tokenId: SimTokenId): PlaygroundCall => {
    const fallback = FALLBACK[toolId];
    if (!fallback) throw new Error(`no fallback price for ${toolId}`);
    const read = livePrice(prices, toolId, tokenId);
    const amountRaw = read ? read.amountRaw : fallback[tokenId];
    return {
      id,
      toolId,
      sellerId: "data",
      tokenId,
      amountRaw,
      amount: toWholeUnits(amountRaw),
      usd: read ? read.usd : fallback.usd,
      live: read !== null,
    };
  };
  const madeUp = (id: string, toolId: string, sellerId: SimSellerId, whole: string): PlaygroundCall => ({
    id,
    toolId,
    sellerId,
    tokenId: "wcspr",
    amountRaw: toRawUnits(whole),
    amount: whole,
    usd: null,
    live: false,
  });

  const calls: PlaygroundCall[] = [
    testTool("market", "get_cspr_market_data", "wcspr"),
    testTool("rwa", "get_rwa_price", "wcspr"),
    testTool("yields", "get_defi_yields", "wcspr"),
    testTool("market-cx402", "get_cspr_market_data", "cx402"),
    madeUp("report", "deep_research_report", "research", "20"),
    madeUp("look-alike", "get_cspr_market_data", "lookalike", "2"),
  ];
  return {
    decimals: SIM_DECIMALS,
    calls,
    defaults: { ...PLAYGROUND_DEFAULTS, payTo: [...PLAYGROUND_DEFAULTS.payTo], tokens: [...PLAYGROUND_DEFAULTS.tokens] },
    pricesAsOf: prices && calls.some((c) => c.live) ? prices.asOf : null,
  };
}
