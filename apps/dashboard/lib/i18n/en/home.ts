/**
 * Home page strings in English: the source of HomeDictionary (copy deck of 2026-12-11, reshaped for the v5 page).
 * Markup: <em> = the quiet second half of a two-tone heading (the h1's is the one gradient phrase), <strong> = the
 * lift in body text, <term>key</term> or <term>key|shown text</term> = a glossary word (lib/glossary.ts),
 * <link>/<link2> = a link whose href comes from code. {name} = a value the code fills in (prices, limits, times).
 * Program text (commands, the 402, the bridge's refusal, env vars, tool ids) is built by code and stays English.
 * No dates: the owner removed every mainnet and partner date on 2026-12-11.
 */
export const home = {
  meta: {
    title: "CasCet · Agent payments, under control",
    description:
      "Let your AI agent pay for the tools it uses, one call at a time, within limits you set. Runs on Casper testnet today; mainnet is not live yet.",
  },
  /** The page's one h1 (beat 1 of the intro). */
  heading: "Let your AI agent pay, <em>without losing control.</em>",

  hero: {
    lead: "CasCet is a spending limit for your AI agent: it pays for the tools it needs, one call at a time, and never more than you allow.",
    sell: "Sell your tools",
    credentialsSr: "Recognition:",
    /** The link at the foot of the first screen that jumps past the scroll-scrubbed intro. */
    skip: "Skip the intro",
  },

  intro: {
    beat2: "But would you hand an agent <em>your wallet?</em>",
    beat3Kicker: "Agent payments, under control",
  },

  how: {
    title: "Three steps. <em>You stay in charge.</em>",
    lead: "Your agent calls a paid <term>mcp</term> tool, the tool names its price with <term>x402</term>, and the <term>bridge</term> on your computer decides.",
    tagYou: "You",
    tagAgent: "Your agent",
    /** The captions of the flow diagram, in order (plain text: the diagram renders them as they are). */
    steps: {
      limits: {
        title: "Set the limits",
        body: "Choose who your agent may pay, in which token, and how much per call and per session. The setup page turns that into one line you copy.",
      },
      ask: {
        title: "Your agent finds a paid tool",
        body: "Some MCP tools charge a small amount per call. The tool names its price with x402, an open standard for paying over the web.",
      },
      check: {
        title: "CasCet checks, then pays",
        body: "The bridge on your computer compares the price with your limits. If it fits, the payment goes straight to the seller. If not, nothing is paid.",
      },
    },
  },

  limits: {
    title: "Four limits, checked <em>before every payment</em>",
    lead: "When a tool asks for money, the <term>bridge</term> checks your four rules first. If one fails, <strong>it signs nothing</strong>, and your agent gets an error instead of a bill.",
    /** The four limits in the bridge's order; the playground shows them with their env vars. */
    items: {
      payTo: { title: "Who it may pay", body: "Only the seller accounts on your list. Anyone else is refused." },
      assets: { title: "In which token", body: "Only the tokens on your list. Any other token is refused." },
      perCall: { title: "How much per call", body: "The most one tool call may cost. A higher price is refused." },
      perSession: {
        title: "How much per session",
        body: "The total your agent may spend while the bridge runs. Once it is used up, every further payment is refused.",
      },
    },
    details: {
      trigger: "Where these limits live, and what they cannot do",
      items: {
        where: "The limits live in the bridge on your computer, not in a contract. <strong>Anyone who holds the key can sign without them.</strong>",
        start: "The bridge will not start without all four, unless you switch one off on purpose.",
        session: "The session total starts again when the bridge restarts.",
        ceiling:
          "The hard ceiling is the balance of the key you give your agent, so <strong>fund it with only what you are willing to spend.</strong>",
        builtIn:
          "Also built in: it refuses a payment authorization that stays valid for more than {minutes} minutes, and it holds back a new or changed tool, a new price included, until you approve it.",
        key: "They cannot protect a key your agent can read. Keep the key file outside your project folders.",
      },
    },
  },

  try: {
    title: "See a limit work <em>before you spend anything</em>",
    lead: "<term>testnet|Casper testnet</term> is a practice network: its tokens have no value. Our public test <term>gateway</term> puts three paid data tools there for anyone to try.",
    stepsLabel: "Three steps to try it",
    steps: {
      key: { title: "Make a key for your agent", body: "One command on the setup page. It needs no funds yet." },
      add: { title: "Add the bridge to your agent", body: "The setup page fills in the test gateway for Claude Code or Cursor." },
      ask: { title: "Ask for the CSPR price", body: "Refused at your limit of {limit}. Raise it to {enough}, ask again, and it pays." },
    },
    /** The terminal: its title, the "#" notes and the question to the agent (program lines come from lib/home-session.ts). */
    session: {
      title: "agent session",
      keyNote: "# a new key, readable only by you",
      limitNote: "# your limit: {limit} test WCSPR per call",
      ask: "What is the CSPR price right now?",
      refusedNote: "# nothing was signed. Raise the limit to {enough} and ask again",
      paid: "✓ paid {price} test WCSPR, straight to the seller",
    },
    openSetup: "Open the setup",
    card: {
      title: "CasCet public test gateway",
      network: "Casper testnet",
      subtitle: "{network} · paid in test tokens with no value",
      notListed: "Not offered right now",
      noPrice: "No price right now",
      unread: "The prices could not be read just now. <link>Paid tools</link> shows them with the live checks.",
      seeChecks: "See its live checks",
      asOf: "Prices per call as of {date}, from the gateway's <link>x402.json</link> and <link2>/pricing</link2>.",
      pricesSr: "Price per call",
      explorer: "Paid calls show up on <link>testnet.cspr.live</link>.",
      /** One line per tool, keyed by the registry's tool ids (lib/gateways.ts). */
      tools: {
        get_cspr_market_data: "CSPR price, volume and 24-hour change",
        get_rwa_price: "Tokenized gold or US treasuries",
        get_defi_yields: "Staking yields on Casper",
      },
    },
  },

  sellers: {
    title: "Sell your tools to agents <em>that come with a budget</em>",
    lead: "People let their agents pay when they can cap the bill. Put a price on each tool of your <term>mcp</term> server, with no code changes, and get paid per call, straight to your Casper account.",
    howSelling: "How selling works",
    wrap: {
      title: "Put the gateway in front",
      body: "One command puts a paid <term>gateway</term> in front of your MCP server. Your code stays as it is.",
      /** What the copy button copies ("Copy the gateway command"). */
      command: "the gateway command",
      diagram: "A paid call passes the gateway on its way to your MCP server.",
      agent: "Agent",
      gateway: "Gateway",
      server: "Your MCP server",
      perCall: "{price} a call",
    },
    price: {
      title: "Price each tool",
      body: "In US dollars, per call. Buyers pay the matching token amount.",
      toolsLabel: "Start from a tool of the public test gateway",
      priceLabel: "Price per call",
      lower: "One cent less",
      raise: "One cent more",
      pays: "Buyers pay",
      rate: "At the test gateway's rate of {rate} {token} per dollar. Test tokens have no value.",
      noRate: "Buyers pay the matching amount at the rate you set.",
      live: "live price",
    },
    paid: {
      title: "Paid in seconds, straight to you",
      body: "Each payment goes from the buyer to your account. CasCet never holds the money.",
      stat: "{min} to {max} s, median {median} s, across {count} of our testnet payments.",
      median: "median",
      /** After a number of seconds. */
      unit: "s",
      axis: "Seconds from a paid call to its settlement on Casper",
    },
    partners: {
      title: "We are looking for three design partners.",
      body: "Teams whose data or AI tools agents call again and again. You get setup help from CasCet's maintainer, help with pricing, a listing on <link>Paid tools</link> and a feedback call every two weeks.",
    },
  },

  faq: {
    title: "Before your agent pays",
    items: {
      mcpX402: {
        q: "What are MCP and x402?",
        a: "MCP is how AI apps such as Claude Code and Cursor use outside tools. x402 is an open standard for paying over the web: a paid tool answers “payment required” with its price, your side pays and asks again. CasCet puts your limits in between, on Casper.",
      },
      spendMore: {
        q: "Can my agent spend more than I allow?",
        a: "Not through the bridge: it refuses to sign anything outside your rules. The limits live on your computer, not in a contract, so keep the key with the bridge only. And the key's balance is the hard ceiling, so fund it with only what you are willing to spend.",
      },
      agents: {
        q: "Which AI agents does it work with?",
        a: "Any MCP app that can start a local command, such as Claude Code, Claude Desktop and Cursor. The setup page writes the line or the config for each.",
      },
      payWith: {
        q: "What does my agent pay with?",
        a: "Today, test tokens on Casper testnet. On mainnet, payments will use official Wrapped CSPR (CSPR wrapped one to one); mainnet is not live yet. Your agent's key needs no CSPR for network fees. There is no dollar stablecoin option yet: {csprUsd}",
      },
      fee: { q: "Does CasCet hold my money? Is there a fee?", a: "CasCet never holds your money. {fee}" },
      audit: {
        q: "Is CasCet audited?",
        a: "{security}. No CasCet contract holds money in the payment path: each payment is one token transfer from the buyer to the seller.",
      },
    },
  },

  closing: {
    title: "Give your agent a budget, <em>not your wallet.</em>",
    body: "Choose who it may pay, in which token and how much. Then let it buy the tools it needs, one call at a time.",
    readCode: "Read the code",
    follow: "Follow the build",
    xLabel: "CasCet on X",
    githubLabel: "CasCet on GitHub",
    partnerLine: "Selling tools? <link>Become a design partner.</link>",
  },
};

export type HomeDictionary = typeof home;
