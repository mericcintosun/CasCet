/**
 * /tools strings in English: the source of ToolsDictionary (copy deck §4, reworked for the v5 page).
 * Prices, dates, URLs, commands, raw amounts and the check requests come from lib/ through {placeholders} or
 * code. <term>key</term> is a glossary word (lib/glossary.ts); <em> is the quiet half of a two-tone heading.
 */
export const tools = {
  meta: {
    title: "Paid tools for AI agents",
    description:
      "Paid MCP tools your AI agent can use with CasCet, with live prices, live checks and a setup with your limits filled in.",
  },

  header: {
    title: "Paid tools your AI agent can use",
    lead: "Each gateway below is a payment gate in front of an <term>mcp</term> server: your agent pays it per call. Prices and checks are read live when you open this page.",
  },

  /** Network and token names on this page ({network}, {tokens}). */
  networks: {
    testnet: "Casper testnet",
    mainnet: "Casper mainnet",
  },
  tokens: {
    wcsprTestnet: "Wrapped CSPR (official, testnet)",
    wcsprMainnet: "Wrapped CSPR (official)",
    cx402: "CX402 (CasCet test token)",
    /** The popover of the CX402 chip. */
    cx402Note: "CasCet's own test token. It has no value and exists only on testnet.",
  },

  /** Gateway names on this page, keyed by the registry's gateway ids (lib/gateways.ts). */
  gatewayNames: {
    "public-test-gateway": "CasCet public test gateway",
  } as Record<string, string>,

  /** The live status panel beside the title, read in the browser from /api/status. */
  status: {
    /** Under "5/5". */
    passing: "checks pass",
    /** Under "262 ms". */
    median: "median response time",
    /** From the checks' own answers. */
    facts: "Gateway {version} · x402 version {x402}",
    seeChecks: "See each check",
  },

  testnet: {
    /** Rendered with rich(): the <em> half reads quieter. */
    heading: "{network} <em>· test tokens with no value</em>",
    empty: "No testnet gateway is listed right now.",
  },
  mainnet: {
    heading: "{network} · not live yet",
    body: "No mainnet gateway yet. Design partners' tools appear here once they take payments on mainnet.",
    sellHere: "Sell your tools here",
  },

  card: {
    runBy: "Run by {operator} on {network}",
    endpoint: "MCP address",
    copyEndpoint: "the MCP address",
    facts: {
      network: "Network",
      tokens: "Tokens",
      settle: "Settle time",
      settleValue: "{min}–{max} s",
      settleNote: "A paid call takes a few seconds longer while the payment settles on Casper: {min} to {max} s in our testnet runs.",
      payTo: "Paid to",
      payToNote: "The seller's own account: every payment goes straight to it. The setup puts it in your agent's list of allowed sellers.",
      copyPayTo: "the seller's account",
    },
    tableCaption: "Paid tools of the {gateway}, with the price of one call",
    colTool: "Tool",
    colPrice: "Price per call",
    priceSr: "Price per call:",
    or: "or",
    unavailable: "Price not available",
    notOffered: "Not offered right now",
    paymentNoteTestnet: "Paid in {tokens}: test tokens with no value.",
    paymentNote: "Paid in {tokens}.",
    asOf: "Prices from the gateway's own list, as of {date}.",
    asOfNoDate: "Prices from the gateway's own list.",
    unread: "The gateway's prices could not be read just now. They show again once it answers.",
    addToAgent: "Add to my agent",
    /** The fold under a tool's row. */
    details: {
      toggle: "{tool}: what its 402 asks for",
      title: "What its 402 asks for",
      route: "Route",
      raw: "raw units",
      decimals: "{decimals} decimals",
    },
  },

  /** Keyed by the registry's tool ids (lib/gateways.ts). */
  toolDescriptions: {
    get_cspr_market_data: "Live CSPR price in US dollars, with 24-hour volume and price change",
    get_rwa_price: "Price of tokenized gold (PAXG) or US treasuries (OUSG)",
    get_defi_yields: "Yields on Casper: native staking and liquid staking (stCSPR)",
  } as Record<string, string>,

  checks: {
    title: "Live checks, <em>right now</em>",
    lead: "Five requests this website sends to the gateway. Select one to see what it asks and what came back.",
    listLabel: "The five checks",
    loading: "Checking the gateway…",
    failedLoad: "The live checks could not be loaded just now.",
    checkedAt: "Checked {time}",
    refresh: "Check again",
    responseSr: "Response time:",
    none: "none",
    request: "Request",
    result: "Last result",
    noResult: "No result yet.",
    json: "The same report as JSON:",
    states: {
      up: "passing",
      degraded: "warning",
      down: "failing",
      skipped: "not checked",
      pending: "checking",
    },
    summary: {
      none: "No check results yet.",
      allPass: "All {total} checks pass.",
      partial: "{up} of {total} checks pass",
      failOne: "{n} fails",
      failMany: "{n} fail",
      warning: "{n} with a warning",
      skipped: "{n} not checked",
    },
    items: {
      discovery: {
        label: "Paid-tool list",
        meaning: "Agents can find the paid tools and their prices.",
      },
      mcp: {
        label: "MCP address",
        meaning: "An MCP app such as Claude Code or Cursor can connect.",
      },
      paywall: {
        label: "Paywall",
        meaning: "An unpaid call is refused with HTTP 402 and the payment terms.",
      },
      upstream: {
        label: "Tool server",
        meaning: "The gateway reaches the tool server behind it.",
      },
      feePayer: {
        label: "Fee payer",
        meaning:
          "Payments can settle: the account that pays their network fees holds at least {up} CSPR. It belongs to {facilitator}, which settles this gateway's payments. Under {down} CSPR, the check fails.",
      },
    },
    facilitators: {
      selfHosted: "CasCet's self-hosted facilitator",
    },
    notes: {
      timing: "The checks run from this website at most {ttl}. This page asks again {poll} while it is open.",
      everyMinute: "every minute",
      everySeconds: "every {seconds} seconds",
      noHistory: "No history is kept: you see the state now, not yesterday.",
      noPayment: "No check pays for a tool or runs one. The paywall check sends an unpaid call and expects it to be refused.",
    },
  },

  checkYourself: {
    title: "Check it <em>yourself</em>",
    lead: "The same requests, from your own terminal. All you need is curl.",
    /** Accessible name of the two tabs. */
    tabsLabel: "Requests",
    list: {
      tab: "List the tools",
      copyLabel: "the price list command",
      /** A "#" line in the terminal, after the command. */
      comment: '# Prices are in raw units: "amount": "{raw}" is {amount} {symbol}.',
      commentPlain: "# Prints each paid tool and its price, in raw units.",
    },
    unpaid: {
      tab: "See the 402",
      copyLabel: "the unpaid call command",
      comment: "# 402 Payment Required: the tool names its price and waits to be paid.",
    },
  },
};

export type ToolsDictionary = typeof tools;
