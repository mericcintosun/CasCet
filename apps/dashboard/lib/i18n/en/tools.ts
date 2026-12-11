/**
 * /tools strings in English: the source of ToolsDictionary. Plain words for a first-time visitor; the developer
 * details live behind the one "Show setup details" disclosure. Prices, dates, URLs and commands come from lib/
 * through {placeholders} or code. <em> is the quiet half of a two-tone heading.
 */
export const tools = {
  meta: {
    title: "Paid tools for AI agents",
    description: "Paid tools your AI agent can use with CasCet, with live prices and a live status. Runs on the Casper test network today.",
  },

  header: {
    title: "Paid tools your AI agent can use",
    lead: "Your agent pays a small price each time it uses one of these tools. Prices and status are live.",
  },

  /** Network names on this page ({network}). */
  networks: {
    testnet: "Casper testnet",
    mainnet: "Casper mainnet",
  },

  /** Gateway names on this page, keyed by the registry's gateway ids (lib/gateways.ts). */
  gatewayNames: {
    "public-test-gateway": "CasCet public test gateway",
  } as Record<string, string>,

  /** The status panel beside the title, read in the browser from /api/status. */
  status: {
    /** The state in one word. */
    words: {
      checking: "Checking",
      unavailable: "Unknown",
      operational: "Online",
      degraded: "Partly online",
      down: "Offline",
    },
    /** The state in one plain sentence. */
    lines: {
      checking: "Checking the tools now…",
      unavailable: "We could not check the tools just now.",
      operational: "Every tool is working and taking payments.",
      degraded: "The tools work, but something is not right.",
      down: "The tools are not taking payments right now.",
    },
    /** {time} is the visitor's own clock ("23:06"). */
    checkedAt: "Checked at {time}",
    refresh: "Check again",
  },

  testnet: {
    /** Rendered with rich(): the <em> half reads quieter. */
    heading: "{network} <em>· test tokens with no value</em>",
    empty: "No testnet tools are listed right now.",
  },
  mainnet: {
    heading: "{network} · not live yet",
    body: "No tools take real payments yet. Mainnet tools will be listed here when they go live.",
    sellHere: "Sell your tools here",
  },

  card: {
    runBy: "Run by {operator}",
    tableCaption: "Paid tools of the {gateway}: price per call and status",
    colTool: "Tool",
    colPrice: "Price per call",
    colStatus: "Status",
    priceSr: "Price per call:",
    online: "Online",
    offline: "Offline",
    unavailable: "No price yet",
    notOffered: "Not offered right now",
    unread: "Prices could not be read just now. They come back once the gateway answers.",
    addToAgent: "Add to my agent",
  },

  /** Plain names of the registry's tools, keyed by tool id (lib/gateways.ts). A tool without one shows its id. */
  toolNames: {
    get_cspr_market_data: "CSPR market data",
    get_rwa_price: "Gold and treasury prices",
    get_defi_yields: "Casper staking yields",
  } as Record<string, string>,

  /** One plain line per tool, keyed by tool id. A tool without one shows the registry's English line. */
  toolDescriptions: {
    get_cspr_market_data: "The live CSPR price in US dollars, with its 24-hour change.",
    get_rwa_price: "The live price of tokenized gold or US treasury bonds.",
    get_defi_yields: "What you can earn by staking CSPR on Casper.",
  } as Record<string, string>,

  /** The one disclosure with the developer details. */
  setup: {
    toggle: "Show setup details",
    lead: "For developers: the server address, two requests to run yourself and what we check.",
    address: "Server address for your AI app",
    copyAddress: "the server address",
    commandsTitle: "Try it from a terminal",
    list: {
      tab: "List the tools",
      copyLabel: "the price list command",
      /** A "#" line in the terminal, after the command. */
      comment: "# Prints each paid tool and its price.",
    },
    unpaid: {
      tab: "Call without paying",
      copyLabel: "the unpaid call command",
      comment: "# 402 means: pay first. The tool waits for the payment.",
    },
    checksTitle: "What we check",
    states: {
      up: "OK",
      degraded: "Warning",
      down: "Failing",
      skipped: "Not checked",
      pending: "Checking",
    },
    checks: {
      discovery: { label: "Tool list", meaning: "Agents can find the tools and their prices." },
      mcp: { label: "Connection", meaning: "AI apps such as Claude Code or Cursor can connect." },
      paywall: { label: "Payment step", meaning: "A call without payment is asked to pay first." },
      upstream: { label: "Tool server", meaning: "The tools behind the gateway answer." },
      feePayer: { label: "Network fees", meaning: "There is enough CSPR to pay the network fee of each payment." },
    },
  },
};

export type ToolsDictionary = typeof tools;
