/**
 * Data of the homepage that lib/home-content.test.ts checks against its sources: the worked example the "Try it
 * on testnet" session plays (a real tool of the public test gateway at its real price, refused by the /connect
 * preset and paid under a higher limit), the command a seller runs, and the settle times the seller section
 * quotes. Plain data and pure values: server and client code may import it.
 */
import { cliCommand } from "./connect-config";
import { formatUnits } from "./gateway-prices";
import { CONNECT_PRESETS, NETWORK_LABELS, PUBLIC_TEST_GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";

// ── The worked example ───────────────────────────────────────────────────
// One example runs through the "Try it on testnet" session and its three steps. The tests tie it to the public
// test gateway's prices (lib/fixtures/) and to the /connect preset, so a price change there fails a test here.

/** The network of the example: the public test gateway's ("Casper testnet"). */
export const EXAMPLE_NETWORK_LABEL = NETWORK_LABELS[PUBLIC_TEST_GATEWAY.network];

/** A paid tool of the public test gateway and its price in test Wrapped CSPR, in whole tokens. */
export const EXAMPLE_TOOL = { id: "get_cspr_market_data", price: "5.85" } as const;

/**
 * The limits the session raises to, in whole tokens: 12 per call is above every price of the public test gateway,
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

/** EXAMPLE_LIMITS.perCall in raw units (9 decimals), the value the session raises CASCET_MAX_PER_CALL to. */
export const EXAMPLE_PER_CALL_RAW = "12000000000";

/** The MCP server name the /connect page writes for the bridge (sanitizeServerName's default). */
export const EXAMPLE_SERVER_NAME = "cascet";

// ── For sellers ──────────────────────────────────────────────────────────

/** The command that puts the paid gateway in front of a seller's MCP server, pinned to the CLI release of the site. */
export const SELLER_WRAP_COMMAND = cliCommand("wrap");

/**
 * The tool and price the seller section shows when the public test gateway's prices cannot be read: the one-tool
 * example of a cascet.config.json ("search" at $0.02 a call), also the price tag of its gateway diagram.
 */
export const SELLER_EXAMPLE = { toolId: "search", usd: "0.02" } as const;

/**
 * How long a paid call waits for its payment to settle on Casper: 27 settled testnet receipts of CasCet's own
 * gateway, 4.2 to 13.7 s, median 11.0 s (internal review of 2026-12-11; the same numbers as the /sell FAQ).
 * The page rounds them to whole seconds ("4 to 14 s, median 11 s").
 */
export const SETTLE_SECONDS = { min: 4.2, max: 13.7, median: 11.0, payments: 27 } as const;
