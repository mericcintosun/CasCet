/**
 * Copy and data of the homepage (app/page.tsx and components/landing/*) that
 * lib/home-content.test.ts checks: the worked example of the hero card and of
 * "Try it on testnet", the "Where CasCet stands" table and the FAQ.
 *
 * Owner-decision wording (fee line, mainnet wording, csprUSD line) is imported
 * from lib/site.ts and never retyped here. Plain data and pure helpers: import
 * it from server components; hand only plain values to client components.
 */
import { CLI_PACKAGE, CLI_VERSION } from "./connect-config";
import { formatUnits } from "./gateway-prices";
import { CONNECT_PRESETS, NETWORK_LABELS, PUBLIC_TEST_GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";
import {
  CSPRUSD_LINE,
  FEE_LINE,
  GITHUB_URL,
  MAINNET_PLANNED_TEXT,
  NPM_CLI_URL,
  ONCHAIN_DOC_URL,
  SECURITY_POLICY_URL,
  type TextLink,
} from "./site";

// ── The worked example ───────────────────────────────────────────────────
// One example runs through the hero card and the "Try it on testnet" steps.
// The tests tie it to the public test gateway's prices (lib/fixtures/) and to
// the /connect preset, so a price change there fails a test here.

/** The network of the example: the public test gateway's ("Casper testnet"). */
export const EXAMPLE_NETWORK_LABEL = NETWORK_LABELS[PUBLIC_TEST_GATEWAY.network];

/** A paid tool of the public test gateway and its price in test Wrapped CSPR, in whole tokens. */
export const EXAMPLE_TOOL = { id: "get_cspr_market_data", price: "5.85" } as const;

/**
 * The limits of the hero card, in whole tokens: 12 per call is above every
 * price of the public test gateway, so every tool can be paid; 60 per session
 * is the /connect preset's session limit.
 */
export const EXAMPLE_LIMITS = { perCall: "12", perSession: "60" } as const;

/** A price above EXAMPLE_LIMITS.perCall, for the hero card's refused row. */
export const EXAMPLE_REFUSED_PRICE = "20";

const PRESET = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];

/** The per-call limit of the /connect preset, in whole tokens ("1"): below every price, so the first call is refused. */
export const PRESET_PER_CALL = formatUnits(PRESET.maxPerCallRaw, PRESET.decimals);

/** The /connect preset's limits in raw units, as the bridge reads them (the homepage's refusal card). */
export const PRESET_LIMITS_RAW = { perCall: PRESET.maxPerCallRaw, perSession: PRESET.maxSessionRaw } as const;

/** EXAMPLE_TOOL's price in raw units of test Wrapped CSPR (9 decimals), the amount its 402 asks for. */
export const EXAMPLE_TOOL_PRICE_RAW = "5850000000";

// ── Where CasCet stands ──────────────────────────────────────────────────

/** The date the status table was last checked against its links. Change it with every review. */
export const STATUS_REVIEWED_ON = "2026-12-11";

export interface StatusRow {
  /** The column "What". */
  what: string;
  /** The column "Today": one or two plain sentences. */
  today: string;
  /** The column "Check it": a path on this site ("/…"), an in-page anchor ("#…") or an https link. */
  checks: readonly TextLink[];
}

/** The FAQ item that answers what an agent pays with (the status table links to it). */
export const FAQ_PAY_WITH_ID = "faq-pay-with";

/**
 * A paid call to the public test gateway from another Casper Forward team, on
 * 2026-11-20 (from the gateway's receipts; the team is named only with its OK).
 */
const OUTSIDE_PAYMENT_TX = "https://testnet.cspr.live/transaction/2c41d4b801ce84aa7040dcd3018c1dcaa19a7fa3b5f527be40fc49e26492c470";

export const STATUS_ROWS: readonly StatusRow[] = [
  {
    what: "Public test gateway",
    today: `Live on ${EXAMPLE_NETWORK_LABEL}: ${PUBLIC_TEST_GATEWAY.tools.length} paid data tools at $0.01 to $0.02 a call, paid in test tokens.`,
    checks: [{ text: "Paid tools (live checks)", href: `/tools#${PUBLIC_TEST_GATEWAY.id}` }],
  },
  {
    what: "Spending limits",
    today: "Built into cascet connect; enforced on your machine, not by a contract.",
    checks: [{ text: "Source code", href: `${GITHUB_URL}/blob/main/packages/client/src/policy.ts` }],
  },
  {
    what: "Packages",
    today: `${CLI_PACKAGE} ${CLI_VERSION} on npm, published from GitHub Actions with provenance.`,
    checks: [{ text: "npm", href: NPM_CLI_URL }],
  },
  {
    // Only one of the outside payments can be linked today, so the row names no number of teams.
    what: "Outside use",
    today: "Paid calls tested on testnet with other Casper Forward teams.",
    checks: [{ text: "A paid call on 20 Nov 2026", href: OUTSIDE_PAYMENT_TX }],
  },
  {
    what: "Mainnet",
    today: `${MAINNET_PLANNED_TEXT} with design partners, paid in official Wrapped CSPR, straight from buyer to seller.`,
    checks: [{ text: "Design partners", href: "/sell#apply" }],
  },
  {
    what: "Dollar stablecoin",
    today: `Not yet: ${CSPRUSD_LINE}`,
    checks: [{ text: "FAQ", href: `#${FAQ_PAY_WITH_ID}` }],
  },
  {
    what: "Security",
    today:
      "Internal reviews; no external audit, and none is planned. The January payments do not use the demo contracts CasCet put on mainnet in July 2026.",
    checks: [
      { text: "SECURITY.md", href: SECURITY_POLICY_URL },
      { text: "On-chain deployments", href: ONCHAIN_DOC_URL },
    ],
  },
];

// ── Before your agent pays (FAQ) ─────────────────────────────────────────

export interface FaqItem {
  /** Anchor of the item: a link to #<id> opens it. */
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "faq-spend-more",
    question: "Can my agent spend more than I allow?",
    answer:
      "Not through the bridge: it refuses to sign anything outside your rules. Three things to know. The limits live in the bridge on your machine, not in a contract, so anyone who holds the key can sign without them: keep the key with the bridge only. The session total starts again when the bridge restarts. And the hard ceiling is the token balance of the key you give the agent, so fund it with only what you are willing to spend.",
  },
  {
    id: "faq-agents",
    question: "Which agents can use it?",
    answer:
      "Any MCP host that can start a local command, such as Claude Code, Claude Desktop and Cursor. The setup page writes the line or the JSON for each.",
  },
  {
    id: FAQ_PAY_WITH_ID,
    question: "What does my agent pay with?",
    answer: `Test tokens on testnet. ${MAINNET_PLANNED_TEXT}, paid in official Wrapped CSPR (CSPR wrapped one to one). Your agent's key needs no CSPR for network fees. Sellers can set prices in dollars, converted to tokens at a rate they set and keep current. There is no dollar stablecoin option yet: ${CSPRUSD_LINE}`,
  },
  {
    id: "faq-fee",
    question: "Does CasCet hold my money or take a fee?",
    answer: `No. ${FEE_LINE}`,
  },
  {
    id: "faq-audit",
    question: "Is CasCet audited?",
    answer:
      "No. CasCet has had internal reviews only: no external audit has been done, and none is planned. No CasCet contract holds funds in the payment path. The contracts CasCet put on mainnet in July 2026 are demos, and the January payments do not use them.",
  },
  {
    id: "faq-mcp-x402",
    question: "What are MCP and x402?",
    answer:
      'MCP is how AI apps such as Claude and Cursor reach outside tools. x402 is an open standard for paying over the web: a paid tool answers "payment required" with its price, your side signs a payment and asks again, and the payment settles on the blockchain. CasCet uses it for each MCP tool call, on Casper.',
  },
];
