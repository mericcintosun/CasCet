/**
 * /sell strings in English: the source of SellDictionary (copy-deck-final.md, section 5).
 * Values from code ({version}, {file}, {flag}…) are filled with format(); <em>, <strong>, <code>, <link> are
 * rendered with rich(). Approved lines (status, fee, security, csprUSD, reply time) come from common.facts.
 */
export const sell = {
  meta: {
    title: "Sell your tools to AI agents",
    description:
      "Put a per-call price on each tool of your MCP server, with no code changes, and get paid straight to your Casper account.",
  },
  heading: "Sell your tools to AI agents",

  header: {
    eyebrow: "For teams with data or AI tools",
    title: "Sell your tools to AI agents",
    lead: "Agents that use CasCet come with a budget, so their owners let them pay. Price each tool of your MCP server and get paid per call, straight to your Casper account.",
    applyButton: "See the partner offer",
    diyButton: "Set it up yourself on testnet",
  },

  steps: {
    eyebrow: "How selling works",
    title: "Three steps, <em>no code changes</em>",
    lead: "CasCet's gateway is a small payment gate you run in front of your MCP server. It asks each caller for payment and passes the call on to your server.",
    railLabel: "The three steps",
    stepOf: "Step {n} of {total}",
    copyLabel: "the gateway command",
    wrap: {
      title: "Wrap",
      body: "One command in front of your MCP server, local (stdio) or remote (Streamable HTTP). Tools you neither price nor list as free stay hidden.",
      codeCaption: "Run the paid gateway",
    },
    price: {
      title: "Price",
      body: "Per tool, in US dollars. The gateway turns each price into a token amount at a rate you set.",
      codeCaption: "cascet.config.json, excerpt",
    },
    paid: {
      title: "Get paid",
      body: "Each payment goes from the buyer's key straight to your Casper account. CasCet never holds it.",
    },
    priceLimitNote:
      "CasCet buyers set the most they pay per call. A price above it is refused before anything is signed, so keep prices steady and announce changes.",
  },

  apply: {
    eyebrow: "Design partners",
    title: "Be one of <em>three design partners</em>",
    when: "January to March 2027",
    lead: "We help three teams start selling their tools to agents, and we learn from them.",
    offer: {
      for: { term: "For", detail: "Teams whose data or AI tools agents call again and again." },
      get: {
        term: "You get",
        detail:
          "Setup help from CasCet's maintainer, help choosing prices, a listing on <link>Paid tools</link>, a buyer link for your own docs, and a feedback call every two weeks.",
      },
      ask: {
        term: "We ask for",
        detail:
          "An MCP server (or a plan for one), a Casper account to receive payments, honest feedback, and your OK before we publish results together.",
      },
      goal: {
        term: "Goal of the first call",
        detail: "Your server paid per call on testnet, with its first payment settled on Casper.",
      },
    },
  },

  faq: {
    eyebrow: "FAQ",
    title: "Before you decide",
    items: {
      payWith: {
        q: "What do buyers pay with?",
        a: "Today, on Casper testnet, they pay in test tokens with no value. On mainnet, planned for January 2027, they pay in official Wrapped CSPR, straight to your account. You set prices in US dollars; the gateway converts them at a rate you set and keep current. {csprUsd}",
      },
      cost: {
        q: "What does it cost?",
        a: "{fee} Each payment in Wrapped CSPR also has a Casper network fee of about 1.1 to 1.5 CSPR. The facilitator, the service that settles the payment, pays it, not the buyer: CSPR.cloud's hosted facilitator, or your own if you run one.",
      },
      speed: {
        q: "How fast is a paid call?",
        a: "Seconds, not milliseconds: 4 to 14 s, median 11 s, across 27 of our testnet payments. The buyer gets the result once the payment has settled on Casper.",
      },
      charged: {
        q: "When is a call charged?",
        a: "By default the tool runs first, and the buyer pays only if it succeeds. For a tool you set to settle first (<code>{flag}</code>), the payment settles before the tool runs, and a call that fails after that is not refunded.",
      },
      // update when @cascet/cli 0.1.2 ships
      changes: {
        q: "What if I change a price or a tool?",
        a: "Today each buyer's CasCet bridge holds back a new or changed tool, a new price included, until the buyer approves it. So batch your changes and tell your buyers before you make them.",
      },
      // update when @cascet/cli 0.1.2 ships
      apiKey: {
        q: "Can I wrap a remote server that needs an API key?",
        a: "Not over HTTP yet: the gateway sends no request headers to the server it wraps. Run the server as a local process instead, with the key in its environment (<code>{envKey}</code> in your config).",
      },
      // update when @cascet/cli 0.1.2 ships
      sales: {
        q: "Who sees my sales?",
        a: "Every payment is a public Casper transaction, so anyone can see payments to your account. Your gateway also keeps a log of paid calls: buyer account, tool, amount, time and transaction. With {cli}, anyone who can reach your gateway can read it at <code>{path}</code>: there is no login yet. See <link>the code that serves it</link>.",
      },
      continuity: {
        q: "What happens if CasCet stops?",
        a: "The code is open source (Apache-2.0), and CasCet never holds your money. Payments settle through CSPR.cloud's hosted facilitator or one you run yourself, so a gateway you run keeps working.",
      },
      audit: {
        q: "Is CasCet audited?",
        a: "{security}. No CasCet contract holds money in the payment path: each payment is one token transfer, from the buyer to you. See the <link>security policy</link>.",
      },
    },
  },

  diy: {
    eyebrow: "Do it yourself",
    title: "Prefer to start alone?",
    lead: "This form writes a <code>{file}</code> for Casper testnet, checked against the gateway's own rules, and the commands that run it. The code of your tools stays as it is.",
    note: "Needs a CasCet checkout for the self-hosted facilitator, or a CSPR.cloud access key for the hosted one with official test Wrapped CSPR.",
    trigger: "Set it up yourself (testnet)",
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
      publicUrlHint:
        "The https address of your gateway, with no path. Buyers' bridges reach a remote gateway only over https, so run yours behind an HTTPS reverse proxy. It is written as <code>{key}</code> and used for the buyer link.",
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
      payToHint:
        "x402 pays an <strong>account hash</strong>, not a public key: <code>00</code> + 64 hex or <code>account-hash-…</code>. Paste a public key (<code>01…</code> / <code>02…</code>) and it is converted here, or run <code>{command}</code>. A contract package (<code>hash-…</code>) cannot be paid.",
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
      title: "Token and facilitator",
      lead: "A facilitator is the service that checks and settles each payment. Pick a setup that can settle your token.",
      tabsLabel: "Settlement setup",
      selfHostedTab: "Self-hosted · {token}",
      hostedTab: "Hosted · {token}",
      wcsprTestnet: "Wrapped CSPR (official, testnet)",
      selfHosted1:
        "{token} takes an <code>amount</code> argument in <code>transfer_with_authorization</code>, so only CasCet's self-hosted facilitator settles it. You run that facilitator next to your gateway, from a CasCet checkout: Run it has the commands.",
      selfHosted2:
        "It listens on {url}, pays the network fee of each settlement from a key you fund with testnet CSPR, and only settles to the account in <code>{env}</code> (see <link>docs/onchain.md</link>).",
      hosted1:
        "The hosted facilitator (<code>{host}</code>) needs your CSPR.cloud access key. It only settles CEP-3009 tokens whose <code>transfer_with_authorization</code> takes <code>value</code>, such as the {token} filled in below. {otherToken} cannot settle there: every settlement would revert.",
      hosted2:
        "The config also names a public Casper testnet node (<code>{key}</code>), so the gateway checks each payment on-chain before the hosted facilitator verifies it.",
      assetHash: "Token package hash",
      assetHashHint: "CEP-18 token with transfer_with_authorization",
      assetName: "Token name",
      assetNameHint: "must match the token's on-chain name (signed in the authorization)",
      symbol: "Symbol",
      decimals: "Decimals",
      rate: "Tokens per US dollar (tokensPerUsd)",
      rateHint: "How many whole tokens equal one US dollar. The gateway converts every dollar price at this rate, so keep it current.",
      rateLive: "The public test gateway uses <strong>{rate}</strong> for this token (prices of {date}).",
      rateUnread: "The public test gateway's prices could not be read just now, so no rate is filled in.",
      rateExample: "e.g. {rate}",
      facilitatorUrl: "Facilitator URL",
      facilitatorToken: "Facilitator access token",
      facilitatorTokenHostedHint: "your CSPR.cloud access token",
      facilitatorTokenOtherHint: "only if your facilitator requires one",
      optional: "optional",
    },
    tools: {
      title: "Tools and prices",
      lead: "Price each tool per call, in US dollars. A tool that is neither priced nor listed as free is hidden from buyers, unless you set a default price.",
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
      units: "= {amount} {symbol} per call ({raw} raw units)",
      tokensFallback: "tokens",
    },
    issues: {
      assetEmpty: "enter the CEP-18 token's package hash",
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
      getCasCet: "Get CasCet and make a key for the facilitator's fee payer:",
      getCasCetLabel: "the checkout and key commands",
      fund: "Fund the public key it prints with testnet CSPR: each settlement pays its network fee from it. Then start the facilitator, from the checkout:",
      facilitatorLabel: "the facilitator command",
      save: "Save the config above as <code>{file}</code> next to your server.",
      startSecond: "In a second terminal, from that folder, start the paid gateway:",
      start: "From that folder, start the paid gateway:",
      gatewayLabel: "the gateway command",
      pinNote:
        "These commands pin {version}, the first release with the payment-path security fixes. 0.1.0 is deprecated on npm and ignores the allowlists and caps.",
      buyerLink: "Set up a buyer for this gateway",
      buyerLinkMissing:
        "Add your gateway's public https URL above to get a buyer setup link: it opens the buyer setup with your seller account, token, highest price as the per-call limit, and ten calls at that price as the session limit filled in.",
    },
  },
};

export type SellDictionary = typeof sell;
