/**
 * The worked example behind the homepage's flow diagram (#how-it-works), which lib/home-content.test.ts checks
 * against its sources: a real tool of the public test gateway at its real price, refused by the /connect preset.
 * The page itself shows none of these numbers as text (owner rule of 2026-12-11: no technical details); only
 * refusalOutput() in lib/home-view.ts reads them, for the diagram. Plain data: server and client code may import it.
 */
import { CONNECT_PRESETS, PUBLIC_TEST_PRESET_ID } from "./gateways";

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];

/** The id of a paid tool of the public test gateway. */
export const EXAMPLE_TOOL_ID = "get_cspr_market_data";

/** Its price in raw units of test Wrapped CSPR (9 decimals), the amount the tool asks for. */
export const EXAMPLE_TOOL_PRICE_RAW = "5850000000";

/** The /connect preset's limits in raw units, as the bridge reads them. */
export const PRESET_LIMITS_RAW = { perCall: PRESET.maxPerCallRaw, perSession: PRESET.maxSessionRaw } as const;
