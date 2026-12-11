/**
 * The copy of /sell (app/sell/page.tsx), kept as data so
 * lib/sell-content.test.ts can check it: the config excerpt parses with the
 * gateway's schema, and no text uses a banned phrase.
 *
 * Every claim was checked on 2026-12-11 against the 0.1.1 packages
 * (packages/gateway, packages/core, packages/client; the v0.1.1 tag has the
 * same sources); the comments say where. Owner decisions come from
 * lib/site.ts and are never copied here.
 */
import { cliCommand } from "./connect-config";
import { CSPRUSD_LINE, FEE_LINE, GITHUB_URL, PARTNER_COUNT_TEXT, SECURITY_POLICY_URL, STATUS_LINE, type TextLink } from "./site";

/** Text with links: each string is plain text, each TextLink a link (a path on this site, or another site). */
export type RichText = ReadonlyArray<string | TextLink>;

/** A RichText as plain text. */
export function plainText(text: RichText): string {
  return text.map((part) => (typeof part === "string" ? part : part.text)).join("");
}

/** A term and its explanation, for the definition lists of the page. */
export interface SellFact {
  term: string;
  detail: RichText;
}

// ── Anchors ──────────────────────────────────────────────────────────────

/** The design partner section. Other pages link to /sell#apply. */
export const APPLY_ID = "apply";
/** The do-it-yourself setup: /build answers 308 to /sell#do-it-yourself (next.config.mjs). */
export const DIY_ID = "do-it-yourself";

// ── Header ───────────────────────────────────────────────────────────────

export const SELL_TITLE = "Sell your tools to AI agents";
export const SELL_DESCRIPTION =
  "Put a per-call price on each tool of your MCP server, with no code changes, and get paid straight to your Casper account.";
export const SELL_EYEBROW = "For teams with data or AI APIs";
export const SELL_LEAD =
  "Agents that use CasCet arrive with a budget their owner set, which is why their owners let them pay at all. Put a price on each tool of your existing MCP server, with no code changes, and get paid per call, straight to your Casper account.";
/** The status line of /sell: the site's STATUS_LINE, and the token sellers are paid in. */
export const SELL_STATUS = `${STATUS_LINE}, paid in official Wrapped CSPR`;
/**
 * The header button that scrolls to the partner offer (#apply). It is not
 * PARTNER_CONTACT.label: that label always opens the contact itself.
 */
export const APPLY_BUTTON_LABEL = "See the partner offer";
/** The header button that opens the do-it-yourself setup. */
export const DIY_BUTTON_LABEL = "Set it up yourself on testnet";

// ── Three steps ──────────────────────────────────────────────────────────

export const STEPS_TITLE = "Three steps, no code changes";

/** The command that runs the paid gateway, pinned to the CLI release the site supports. */
export const WRAP_COMMAND = cliCommand("wrap");

/**
 * Six lines of a cascet.config.json: one tool priced at $0.02 a call, one
 * free tool. lib/sell-content.test.ts parses them with @cascet/core's schema.
 */
export const PRICE_EXCERPT = [
  `"pricing": {`,
  `  "tools": {`,
  `    "search": { "price": "$0.02" }`,
  `  },`,
  `  "freeTools": ["list_topics"]`,
  `}`,
].join("\n");

export interface SellStep {
  title: string;
  body: string;
  /** A command or a config excerpt shown under the text, with its caption. */
  code: { caption: string; text: string } | null;
}

export const STEPS: readonly SellStep[] = [
  {
    title: "Wrap",
    // upstream.ts: a stdio process or a Streamable HTTP URL. paywall.ts resolveToolPolicy: a tool that is
    // neither priced nor free (and no pricing.default) is left out of tools/list and refused.
    body: "One command in front of your MCP server, local (stdio) or remote (Streamable HTTP). Tools you neither price nor list as free stay hidden.",
    code: { caption: "Run the paid gateway", text: WRAP_COMMAND },
  },
  {
    title: "Price",
    // config.ts toolPriceSchema: prices are US dollar strings, converted with each token's tokensPerUsd.
    body: "Per tool, in US dollars. The gateway turns each price into a token amount at a rate you set.",
    code: { caption: "cascet.config.json, excerpt", text: PRICE_EXCERPT },
  },
  {
    title: "Get paid",
    // Each x402 payment is one transfer_with_authorization from the buyer to payTo (SECURITY.md, Review status).
    body: "Each payment goes from the buyer's key straight to your Casper account. CasCet never holds it.",
    code: null,
  },
];

/** Under the steps. policy.ts checks the per-call cap before anything is signed (paying-fetch onBeforePaymentCreation). */
export const PRICE_LIMIT_NOTE =
  "CasCet buyers set a limit on the most they pay per call. A price above it is refused before anything is signed, so keep prices steady and announce changes.";

// ── Design partners (#apply) ─────────────────────────────────────────────

export const APPLY_TITLE = "Design partners: January to March 2027";

const partnerCount = PARTNER_COUNT_TEXT.trim();

/** The offer, row by row. */
export const OFFER: readonly SellFact[] = [
  {
    term: "For",
    detail: [
      `${partnerCount ? `${partnerCount[0]!.toUpperCase()}${partnerCount.slice(1)} teams` : "Teams"} whose data or AI tools agents call again and again.`,
    ],
  },
  {
    term: "You get",
    detail: [
      "Setup help from CasCet's maintainer, help choosing prices, a listing on ",
      { text: "Paid tools", href: "/tools" },
      ", a buyer link for your own docs, and a feedback call every two weeks.",
    ],
  },
  {
    term: "We ask for",
    detail: [
      "An MCP server (or a plan for one), a Casper account to receive payments, honest feedback, and your OK before we publish results together.",
    ],
  },
  {
    term: "Goal of the first call",
    detail: ["Your server paid per call on testnet, with its first payment settled on Casper."],
  },
];

// ── Getting paid ─────────────────────────────────────────────────────────

export const PAYMENT_TITLE = "Getting paid, and what it costs";

export const PAYMENT_FACTS: readonly SellFact[] = [
  {
    term: "Token",
    detail: [
      "Buyers pay in official Wrapped CSPR, straight to your account. On Casper testnet, where CasCet runs today, they pay in test tokens with no value.",
    ],
  },
  {
    // config.ts: USD prices only, converted at each asset's tokensPerUsd (it defaults to 50 when left out).
    term: "Dollar prices",
    detail: [
      "You set prices in US dollars. The gateway converts them to tokens at a rate you set and keep current, and buyers pay that token amount.",
    ],
  },
  { term: "CasCet's fee", detail: [FEE_LINE] },
  {
    // docs/mainnet-readiness.md, Gas limit: a Wrapped CSPR settle consumed 1.12 to 1.13 CSPR on testnet;
    // mainnet refunds 75 % of the unused 2.5 CSPR default limit, so it costs about 1.46 CSPR there
    // (audit UX-3: "about 1.1-1.5 CSPR per Wrapped CSPR settle"). The facilitator signs and pays for it.
    term: "Network fee",
    detail: [
      "Each payment in Wrapped CSPR also has a Casper network fee of about 1.1 to 1.5 CSPR. The facilitator, the service that settles the payment, pays it, not the buyer. With the hosted CSPR.cloud facilitator, that is CSPR.cloud's fee payer; with a facilitator you run yourself, it is your own fee-payer key.",
    ],
  },
  {
    term: "Dollar stablecoin",
    detail: [`Not yet. ${CSPRUSD_LINE} Until a dollar stablecoin is live, payments are in Wrapped CSPR.`],
  },
];

// ── Before you decide ────────────────────────────────────────────────────

export const FAQ_TITLE = "Before you decide";

/** The line of the 0.1.1 gateway that serves GET /receipts to anyone, with no login. */
export const GATEWAY_RECEIPTS_CODE_URL = `${GITHUB_URL}/blob/v0.1.1/packages/gateway/src/server.ts#L1176`;

export interface SellQuestion {
  /** Stable value of the accordion item. */
  id: string;
  question: string;
  answer: RichText;
}

/** Seven answers, each true of the 0.1.1 release. */
export const FAQ: readonly SellQuestion[] = [
  {
    // 27 settled local testnet receipts: 4.2 to 13.7 s, median 11.0 s (internal review, 2026-12-11). server.ts
    // executeThenSettle and settleThenExecute answer only after the settlement.
    id: "speed",
    question: "How fast is a paid call?",
    answer: [
      "Seconds, not milliseconds: 4 to 14 s, median 11 s, across 27 of our testnet payments. The buyer gets the result once the payment has settled on Casper.",
    ],
  },
  {
    // server.ts executeThenSettle: a failed tool call is cancelled, not settled. settleThenExecute: no refund.
    id: "charged",
    question: "When is a call charged?",
    answer: [
      "By default the tool runs first, and the buyer pays only if it succeeds. For a tool you set to settle first (settleBeforeExecute), the payment settles before the tool runs, and a call that fails after that is not refunded.",
    ],
  },
  {
    // update when @cascet/cli 0.1.2 ships
    // paywall.ts adds the price to each tool's description; client tool-pins.ts quarantines a changed or new
    // definition until the buyer restarts with --accept-tool-changes.
    id: "changes",
    question: "What if I change a price or a tool?",
    answer: [
      "Today each buyer's CasCet bridge (cascet connect) holds back a new or changed tool, a new price included, until the buyer approves it. So batch your changes and tell your buyers before you make them.",
    ],
  },
  {
    // update when @cascet/cli 0.1.2 ships
    // upstream.ts: an http upstream is opened with no request headers; a stdio upstream gets exactly upstream.env.
    id: "api-key",
    question: "Can I wrap a remote server that needs an API key?",
    answer: [
      "Not over HTTP yet, because the gateway sends no request headers to the server it wraps. Run the server as a local process instead, with the key in its environment (upstream.env in your config).",
    ],
  },
  {
    // update when @cascet/cli 0.1.2 ships
    // server.ts at v0.1.1, line 1176: GET /receipts answers anyone who can reach the gateway, with every
    // receipt (packages/core receipts.ts: payer, tool, amount, time, transaction hash, nonce).
    id: "sales",
    question: "Who sees my sales?",
    answer: [
      "Every payment is a public Casper transaction, so anyone can see payments to your account. Your gateway also keeps a log of paid calls: buyer account, tool, amount, time and transaction. With @cascet/cli 0.1.1, anyone who can reach your gateway can read it at /receipts: there is no login yet. See ",
      { text: "the code that serves it", href: GATEWAY_RECEIPTS_CODE_URL },
      ".",
    ],
  },
  {
    id: "continuity",
    question: "What happens if CasCet stops?",
    answer: [
      "The code is open source (Apache-2.0), and CasCet never holds your money. Payments settle through the hosted CSPR.cloud facilitator or one you run yourself, so a gateway you run keeps working.",
    ],
  },
  {
    // SECURITY.md, Review status: no external audit, and none is planned; the x402 path keeps no funds in CasCet contracts.
    id: "audit",
    question: "Is CasCet audited?",
    answer: [
      "No. CasCet has had internal reviews only: no external audit has been done, and none is planned. No CasCet contract holds funds in the payment path: each payment is one transfer of the token, from the buyer to you. See the ",
      { text: "security policy", href: SECURITY_POLICY_URL },
      ".",
    ],
  },
];

// ── Do it yourself (#do-it-yourself) ─────────────────────────────────────

export const DIY_TITLE = "Do it yourself";
export const DIY_LEAD =
  "Prefer to start alone? The form below writes a cascet.config.json for Casper testnet, checked against the gateway's own rules, and the commands that run it. The code of your tools stays as it is.";
export const DIY_NOTE =
  "Needs a CasCet checkout for the self-hosted facilitator, or a CSPR.cloud access key for the hosted one with official test Wrapped CSPR.";
/** The accordion item that holds the form. */
export const DIY_TRIGGER = "Set it up yourself (testnet)";
