/**
 * Home page strings in English: the source of HomeDictionary (copy deck of 2026-12-11, section 2).
 * Markup: <em> = the one gradient phrase of a heading, <strong> = the white lift in body text, <link>/<link2> = a
 * link whose href comes from code. {name} = a value the code fills in (prices, limits, dates, the shared fact lines).
 * Program output (the refusal card lines, env vars, tool ids) is rendered by code and stays English in both languages.
 */
export const home = {
  meta: {
    title: "CasCet · Agent payments, under control",
    description:
      "Let your AI agent pay for the tools it uses, one call at a time, within limits you set. Live on Casper testnet; mainnet planned for January 2027.",
  },
  /** The page's one h1 (beat 1 of the intro). */
  heading: "Let your AI agent pay, <em>without losing control.</em>",

  hero: {
    lead: "CasCet is a spending limit for your AI agent: it pays for the tools it needs, one call at a time, and never more than you allow.",
    sell: "Sell your tools",
    note: "Try it on Casper testnet first. You need no tokens to see a limit at work.",
    statusSr: "Status:",
    credentialsSr: "Recognition:",
  },

  intro: {
    beat2: "But would you hand an agent <em>your wallet?</em>",
    beat3Kicker: "Agent payments, under control",
  },

  how: {
    eyebrow: "How it works",
    title: "Three steps. <em>You stay in charge.</em>",
    railLabel: "The three steps",
    tagYou: "You",
    tagAgent: "Your agent",
    steps: {
      limits: {
        title: "Set the limits",
        body: "Choose who your agent may pay, in which token, and how much per call and per session. Our setup page turns that into one line you copy.",
      },
      ask: {
        title: "Your agent finds a paid tool",
        body: "Some tools charge a small amount each time they are used. They are MCP tools: MCP is how apps like Claude Code and Cursor plug in outside tools. The tool names its price with x402, an open standard for paying over the web.",
      },
      check: {
        title: "CasCet checks, then pays",
        body: "A small bridge on your computer compares the price with your limits. If it fits, the payment goes straight to the seller. If not, it is refused and nothing is paid.",
      },
    },
  },

  limits: {
    eyebrow: "Spending limits",
    title: "Four limits, checked <em>before every payment</em>",
    lead: "When a tool asks for money, the bridge checks your four rules first. If one fails, <strong>it signs nothing</strong>, and your agent gets an error instead of a bill.",
    items: {
      payTo: { title: "Who it may pay", body: "Only the seller accounts on your list. Anyone else is refused." },
      assets: { title: "In which token", body: "Only the tokens on your list. Any other token is refused." },
      perCall: { title: "How much per call", body: "The most one tool call may cost. A higher price is refused." },
      perSession: {
        title: "How much per session",
        body: "The total your agent may spend while the bridge runs. Once it is used up, every further payment is refused.",
      },
    },
    refusal: {
      title: "a price above your limit",
      commentRules: "# your rules ({raw} = {whole} test WCSPR)",
      commentAsk: "# {tool} asks {price} test WCSPR",
      footnote: "The test tool also accepts {cx402}. These rules do not allow it, so the bridge refuses that too.",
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
    eyebrow: "Try it on testnet",
    title: "See a limit work <em>before you spend anything</em>",
    lead: "Casper testnet is a practice network: its tokens have no value. Our public test gateway, a payment gate in front of three paid data tools, runs there for anyone to try.",
    stepsLabel: "Three steps to try it",
    steps: {
      key: { title: "Make a key for your agent.", body: "One command on the setup page. It needs no funds yet." },
      add: {
        title: "Add the bridge to Claude Code or Cursor.",
        body: "The setup page fills in the test gateway for you. Copy one line or one block.",
      },
      ask: {
        title: "Ask your agent for the CSPR price.",
        body: "The tool costs {price} test WCSPR, more than your limit of {limit}, so the bridge refuses and nothing is signed. Then request test tokens, raise the per-call limit to {enough}, copy the new line and ask again. This time it pays, and the payment shows on <link>testnet.cspr.live</link>.",
      },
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
    },
  },

  sellers: {
    eyebrow: "For teams with data or AI tools",
    title: "Sell your tools to agents <em>that come with a budget</em>",
    lead: "People let their agents pay when they can cap the bill. Put a price on each tool of your MCP server, with no code changes, and get paid per call, straight to your Casper account.",
    feats: {
      wrap: { title: "Put the gateway in front", body: "One command puts a paid gateway in front of your MCP server. Your code stays as it is." },
      price: { title: "Price each tool", body: "In US dollars, per call. Buyers pay the matching token amount." },
      paid: { title: "Get paid per call", body: "Each payment goes from the buyer straight to your account. CasCet never holds the money." },
    },
    offer: {
      title: "Design partners: January to March 2027",
      body: "We are looking for three teams whose data or AI tools agents call again and again. You get setup help from CasCet's maintainer, help with pricing, a listing on <link>Paid tools</link> and a feedback call every two weeks.",
      howSelling: "How selling works",
    },
  },

  faq: {
    eyebrow: "FAQ",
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
        a: "Today, test tokens on Casper testnet. Mainnet is planned for January 2027, with payments in official Wrapped CSPR (CSPR wrapped one to one). Your agent's key needs no CSPR for network fees. There is no dollar stablecoin option yet: {csprUsd}",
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
