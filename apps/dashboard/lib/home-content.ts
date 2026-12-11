/**
 * The worked example behind the homepage's flow diagram (#how-it-works), which lib/home-content.test.ts checks
 * against its sources: a real tool of the public test gateway at its real price, refused by the /connect preset
 * and paid under a higher limit. The page itself shows none of these numbers as text (owner rule of 2026-12-11:
 * no technical details); the diagram and refusalOutput() in lib/home-view.ts read them. Plain data: server and
 * client code may import it.
 */
import { formatUnits } from "./gateway-prices";
import { CONNECT_PRESETS, PUBLIC_TEST_PRESET_ID } from "./gateways";

/** A paid tool of the public test gateway and its price in test Wrapped CSPR, in whole tokens. */
export const EXAMPLE_TOOL = { id: "get_cspr_market_data", price: "5.85" } as const;

/**
 * The limits the example raises to, in whole tokens: 12 per call is above every price of the public test gateway,
 * so every tool can be paid; 60 per session is the /connect preset's session limit.
 */
export const EXAMPLE_LIMITS = { perCall: "12", perSession: "60" } as const;

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];

/** The per-call limit of the /connect preset, in whole tokens ("1"): below every price, so the first call is refused. */
export const PRESET_PER_CALL = formatUnits(PRESET.maxPerCallRaw, PRESET.decimals);

/** The /connect preset's limits in raw units, as the bridge reads them. */
export const PRESET_LIMITS_RAW = { perCall: PRESET.maxPerCallRaw, perSession: PRESET.maxSessionRaw } as const;

/** EXAMPLE_TOOL's price in raw units of test Wrapped CSPR (9 decimals), the amount its 402 asks for. */
export const EXAMPLE_TOOL_PRICE_RAW = "5850000000";
