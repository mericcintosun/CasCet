/**
 * /sell strings in English: the source of SellDictionary. Plain words for a first-time visitor (owner instruction of
 * 2026-12-11: no technical details on the page); the developer setup form (`wizard`) is folded behind one
 * disclosure. Values from code ({fee}, {count}, {max}…) are filled with format(); <em> and <link> parts are rendered
 * with rich(). Approved lines (fee, reply time, the partner button) come from common.facts. No dates, no status tag.
 */
export const sell = {
  meta: {
    title: "Sell your tools to AI agents",
    description: "Put a price on each of your AI tools. AI agents pay you per call, straight to your account.",
  },

  header: {
    title: "Sell your tools to AI agents, <em>paid per call</em>",
    lead: "Put a price on each tool. AI agents pay you every time they use one, straight to your account.",
    applyButton: "See the partner offer",
    diyButton: "Set it up yourself",
  },

  /** The earnings estimator beside the title (lib/sell-estimator.ts). */
  estimator: {
    title: "What could one tool earn?",
    badge: "Estimate",
    price: "Price per call",
    calls: "Calls a day",
    callsInput: "Calls a day, as a number",
    callsInvalid: "Enter a whole number from 0 to {max}.",
    perMonth: "Per month",
    formula: "{calls} calls a day × {price} × {days} days",
    caption: "An estimate, not a promise. Today CasCet runs on the Casper test network, where payments have no value.",
  },

  steps: {
    title: "Three steps, <em>no code changes</em>",
    lead: "CasCet sits in front of your server. It asks for payment and passes paid calls on.",
    tabsLabel: "How selling works",
    connect: {
      title: "Connect",
      body: "Put CasCet in front of your server. Your code stays as it is.",
      sceneLabel: "An AI agent pays CasCet, and CasCet passes the call on to your server.",
      nodes: {
        agent: { label: "AI agent", note: "Its owner gave it spending limits, so it can pay on its own." },
        cascet: { note: "Asks for payment first, then passes the call on." },
        server: { label: "Your server", note: "Stays as it is, and only sees calls that were paid for." },
      },
      hops: { pay: "pays", forward: "passes the call on" },
      note: "Your server never handles a payment.",
    },
    price: {
      title: "Set prices",
      body: "Give each tool a price in dollars. You can keep some tools free.",
      sceneLabel: "Three example tools and their prices",
      tools: { search: "Web search", summary: "Page summary", topics: "Topic list" },
      perCall: "per call",
      free: "Free",
      note: "Agents see the price first, and never pay more than their owner allows.",
    },
    paid: {
      title: "Get paid",
      body: "Each payment goes straight to your account. CasCet never holds your money.",
      sceneLabel: "A payment goes straight from the buyer to your account.",
      nodes: { buyer: "Buyer", seller: "Your account", cascetNote: "never holds your money" },
      transfer: "pays you directly",
      note: "Payments arrive within seconds.",
    },
  },

  apply: {
    title: "Be one of three design partners. <em>We help you start.</em>",
    lead: "We help three teams start selling to AI agents, and learn from them.",
    seats: "{count} seats",
    offerLabel: "The offer",
    offer: {
      for: { term: "Who it's for", detail: "Teams with data or AI tools that agents use often." },
      get: { term: "What you get", detail: "Hands-on setup help, help choosing prices, and a spot on <link>Paid tools</link>." },
      ask: { term: "What we ask", detail: "Honest feedback, and your OK before we share any results." },
    },
  },

  faq: {
    title: "Questions",
    items: {
      code: {
        q: "Do I need to change my code?",
        a: "No. CasCet sits in front of your server, and your code stays as it is.",
      },
      payWith: {
        q: "How do buyers pay?",
        a: "Their AI agent pays per call, within limits its owner sets. Today it runs on the Casper test network with test tokens that have no value; mainnet is not open yet.",
      },
      cost: {
        q: "What does it cost?",
        a: "{fee} So during the pilot you keep the full price of each call.",
      },
      tryFirst: {
        q: "Can I try it first?",
        a: "Yes. Open the setup details below and run it on the Casper test network, where payments have no value.",
      },
      continuity: {
        q: "What if CasCet stops?",
        a: "The code is open source and your money never passes through us, so your setup keeps working.",
      },
    },
  },

  diy: {
    title: "Prefer to set it up yourself?",
    lead: "A short form writes your setup file and the commands to run it on the Casper test network.",
    trigger: "Show setup details",
    loading: "Loading the form…",
  },

  wizard: {
    server: {
      title: "Server",
      lead: "The MCP server you want to sell. Its code stays unchanged.",
      name: "Name",
      transportLabel: "How the gateway reaches your MCP server",
      stdio: "stdio (local process)",
      http: "http (remote)",
      command: "Command",
      args: "Args",
      argsHint: "space-separated",
      url: "Upstream URL",
    },
    address: {
      title: "Gateway address",
      lead: "Where the paid gateway listens, and the https address buyers reach it at.",
      port: "Gateway port",
      publicUrl: "Public URL (publicUrl)",
      publicUrlHint: "The https address buyers reach your gateway at, with no path. Run the gateway behind an HTTPS reverse proxy.",
      errors: {
        empty: "add the https address buyers reach your gateway at",
        notOrigin: "an https address with no path, such as https://mcp.example.com",
        notHttps: "buyers reach a remote gateway only over https",
      },
    },
    payment: {
      title: "Payment",
      lead: "Where your earnings go, on Casper testnet.",
      payTo: "Seller account hash (payTo)",
      payToHint: "Paste your account hash (<code>00</code> + 64 hex) or your public key, which is converted here. You can also run <code>{command}</code>.",
      payToPlaceholder: "00… account hash, or a 01… / 02… public key",
      converted: "Public key converted to its account hash",
      converterFailed: "Could not load the key converter",
      convertFailed: "Could not convert this public key",
      converting: "Converting the public key…",
      publicKeyResult: "public key ({algorithm}):",
      payToResult: "payTo (account hash):",
      retry: "Retry",
    },
    settle: {
      title: "Token and payment service",
      lead: "The payment service checks each payment and completes it. Pick the setup that fits your token.",
      tabsLabel: "Payment service setup",
      selfHostedTab: "Self-hosted · {token}",
      hostedTab: "Hosted · {token}",
      wcsprTestnet: "Wrapped CSPR (official, testnet)",
      selfHosted1: "{token} works only with CasCet's own payment service. You run it next to your gateway: Run it has the commands.",
      selfHosted2: "It listens on {url} and pays each payment's network fee from a key you fund with testnet CSPR (see <link>docs/onchain.md</link>).",
      hosted1: "The hosted payment service (<code>{host}</code>) needs your CSPR.cloud access key. It works with {token}, filled in below, and not with {otherToken}. This path is not proven yet: CasCet has not recorded a payment through it.",
      assetHash: "Token package hash",
      assetHashHint: "Casper token with transfer_with_authorization",
      assetName: "Token name",
      assetNameHint: "must match the token's on-chain name (signed in the authorization)",
      symbol: "Symbol",
      decimals: "Decimals",
      rate: "Tokens per US dollar (tokensPerUsd)",
      rateHint: "How many whole tokens equal one US dollar. The gateway converts every dollar price at this rate, so keep it current.",
      rateLive: "The public test gateway uses <strong>{rate}</strong> for this token (prices of {date}).",
      rateUnread: "The public test gateway's prices could not be read just now, so no rate is filled in.",
      rateExample: "e.g. {rate}",
      facilitatorUrl: "Payment service URL",
      facilitatorToken: "Payment service access token",
      facilitatorTokenHostedHint: "your CSPR.cloud access token",
      facilitatorTokenOtherHint: "only if your payment service requires one",
      optional: "optional",
    },
    tools: {
      title: "Tools and prices",
      lead: "Price each tool per call, in US dollars. A tool with no price that is not listed as free stays hidden from buyers.",
      add: "Add tool",
      group: "Tool {n}",
      fallbackName: "tool {n}",
      name: "Tool name",
      price: "Price per call",
      description: "Description",
      remove: "Remove {name}",
      free: "Free tools",
      freeHint: "comma-separated; visible and callable without payment",
      default: "Default price",
      defaultHint: "charged for every other tool; blank keeps them hidden",
      examplePrefix: "e.g. {value}",
      exampleDescription: "example priced tool",
      units: "= {amount} {symbol} per call",
      tokensFallback: "tokens",
    },
    issues: {
      assetEmpty: "enter the token's package hash",
      rateInvalid: "a positive number, such as {example}",
      rateEmpty: "enter how many whole tokens equal one US dollar",
      port: "a port between {min} and {max}",
      decimals: "an integer from {min} to {max}",
      duplicate: "this tool is listed twice",
      pricedAndFree: "\"{name}\" is both priced and listed as free",
    },
    config: {
      valid: "valid",
      issuesOne: "{n} issue",
      issuesMany: "{n} issues",
      copyLabel: "cascet.config.json",
      fixPayTo: "fix the payTo first",
      downloadBlocked: "Download cascet.config.json: not available, fix the payTo first",
      download: "Download cascet.config.json",
      paysTo: "Payments go to {account}.",
    },
    run: {
      title: "Run it",
      getCasCet: "Get CasCet (you need git, Node.js 22 or newer and pnpm 10) and make a key that pays the payment service's network fees:",
      getCasCetLabel: "the checkout and key commands",
      fund: "Fund the public key it prints with testnet CSPR from the faucet on testnet.cspr.live: it pays the network fee of each payment. Then start the payment service, from the checkout:",
      facilitatorLabel: "the payment service command",
      save: "Save the config above as <code>{file}</code> next to your server.",
      startSecond: "In a second terminal, from that folder, start the paid gateway:",
      start: "From that folder, start the paid gateway:",
      gatewayLabel: "the gateway command",
      buyerLink: "Set up a buyer for this gateway",
      buyerLinkMissing: "Add your gateway's public https URL above to get a setup link for your buyers.",
    },
  },
};

export type SellDictionary = typeof sell;
