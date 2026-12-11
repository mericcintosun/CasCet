/**
 * /connect strings in English: the source of ConnectDictionary. Plain words first: the page is a short guided setup
 * (where your agent may pay, two amounts, one box to copy); everything a developer needs waits behind the one
 * "Show setup details" disclosure. Values, paths, commands and amounts come from lib/ through {placeholders};
 * product names that read the same in every language (Claude Code) are rendered from code, not from here.
 */
export const connect = {
  meta: {
    title: "Set your agent's spending limits",
    description: "Choose where your AI agent may pay and how much, then copy one setup into Claude Code, Cursor or another AI app.",
  },
  heading: "Set your agent's spending limits",

  header: {
    lead: "Choose where your agent may pay and how much. Then copy one setup into your AI app.",
    privacy: "Everything stays in your browser.",
    start: "Start the setup",
    loading: "Loading the setup…",
  },

  /** Two things to do once, above the setup. */
  preflight: {
    title: "Before you start",
    key: {
      title: "Give your agent its own key",
      line: "Copy the key command and run it once in a terminal.",
      copy: "Copy key command",
      copyLabel: "the key command",
    },
    fund: {
      title: "Get test tokens",
      line: "They have no value. You can see a blocked call without any.",
    },
    keep: "Keep the key file out of your agent's folders, and fund it with only what you are happy to spend.",
  },

  /** The three parts of the setup. */
  steps: {
    title: "Three choices, <em>one box to copy</em>",
    where: {
      title: "Where your agent may pay",
      choiceLabel: "Choose where your agent may pay",
    },
    amounts: {
      title: "How much it may spend",
    },
    copy: {
      title: "Copy your setup",
    },
  },

  /** Names the page shows for registry values (lib/gateways.ts keeps the English originals). */
  names: {
    testnet: "Casper test network",
    mainnet: "Casper mainnet",
    wcsprTestnet: "Wrapped CSPR (test)",
    wcsprMainnet: "Wrapped CSPR",
    cx402: "CX402 (CasCet test token)",
    publicTestName: "CasCet's test tools",
    publicTestTab: "CasCet's test tools",
  },

  gateway: {
    tabOther: "Another seller",
    listedLine: "Ready to try on the test network",
    otherLine: "A seller gave you their details",
    listed: {
      about: "Test tokens have no value, so nothing real is spent. Casper mainnet is not open yet.",
      seeTools: "See its tools",
    },
    url: {
      label: "Seller's web address",
      hint: "The seller gives you this address.",
    },
    prefill: {
      title: "A link filled in some fields",
      body: "It set the {fields}. Check them before you copy anything: a link decides where your agent's money may go.",
      mainnet: "It also asked for mainnet, which this page does not set up.",
      confirm: "I have checked them",
      fields: {
        gatewayUrl: "web address",
        seller: "seller",
        sellers: "sellers",
        token: "token",
        tokens: "tokens",
        decimals: "token decimals",
        perCall: "per-call limit",
        session: "session limit",
      },
    },
  },

  list: { and: "{a} and {b}" },

  errors: {
    required: "required",
    oneLine: "one line only",
    decimals: "a whole number from 0 to 18",
  },

  limits: {
    sellers: {
      label: "Who it can pay",
      hint: "The seller's account, one per line. Ask the seller for it.",
      unnamed: "Seller account",
      converting: "checking…",
      retry: "Retry",
      contractPackage: "This is a contract, not a seller account. Ask the seller for their account.",
    },
    tokens: {
      label: "Which token",
      hint: "One token per line. Ask the seller which token they take.",
      unlisted: "Other token",
      otherNetwork: "This token belongs to another network, so no payment here can use it.",
      add: "Add {label}",
    },
    perCall: { label: "Most per call" },
    perSession: { label: "Most per session" },
    unitSr: ", in {unit}",
    unitTokens: "tokens",
    usd: "about ${usd}",
    example: "For example {example}",
    sessionLine: "A session lasts until you restart your AI app.",
    /** One line under the amounts: what the per-call limit means against the listed gateway's prices. */
    coverage: {
      none: "Every test tool costs more than this, so your agent's first call is blocked. That is your limit working.",
      some: "Your agent can use {pass} of the {total} test tools. Pricier calls are blocked.",
      all: "Your agent can use all {total} test tools at this limit.",
      /** The button that sets the per-call limit to cover every test tool. {amount} = "12 WCSPR". */
      raise: "Raise it to {amount}",
    },
    amountErrors: {
      decimalsRange: "token decimals must be 0-18",
      notNumber: "enter a number such as 0.5",
      tooManyDecimals: "use at most {decimals} digits after the point",
      notPositive: "must be more than zero",
      tooLarge: "too large",
    },
  },

  /** The box that holds the setup to copy. */
  box: {
    appLabel: "Your AI app",
    apps: { json: "Other apps", shell: "Command line" },
    summaryLabel: "Your limits",
    anyone: "Anyone",
    anyToken: "Any token",
    noLimit: "No limit",
    copy: "Copy setup",
    copied: "Copied",
    copyLabels: { claude: "the Claude Code setup", json: "the app setup", shell: "the terminal setup" },
    then: {
      claude: "Paste it in a terminal, then start a new Claude Code session.",
      json: "For Cursor, Claude Desktop and similar apps: add it to the app's tool settings, then restart the app.",
      shell: "Paste it in a terminal to try your setup.",
    },
    tryIt: "Then ask your agent: “What is the CSPR price?”",
    needed: "Still needed",
    /** Read out for a limit that is not set yet (the box shows a dash). */
    missing: "not set yet",
    fields: {
      gatewayUrl: "Seller's web address",
      sellers: "Who it can pay",
      sellersConverting: "Who it can pay (checking)",
      tokens: "Which token",
      decimals: "Token decimals",
      perCall: "Most per call",
      perSession: "Most per session",
      pins: "Tool pin file",
      keyFile: "Key file",
    },
    jsonKey: {
      title: "Your app needs the full path of the key file.",
      hint: "It starts with /. The setup details show a command that prints it.",
    },
  },

  /** The one disclosure: the exact setup and every option, for developers. */
  details: {
    show: "Show setup details",
    hide: "Hide setup details",
    lead: "The exact setup and every option, for developers.",
    textTitle: "Your setup as text",
    copy: "Copy",
    claude: {
      run: "Run it in a terminal. It adds the bridge to Claude Code for the folder you run it in; add <code>{scopeFlag}</code> after <code>{addCmd}</code> for every project.",
      change: "To change a limit later, run <code>{removeCmd}</code>, run the new setup, then start a new session.",
    },
    json: {
      where: "Cursor: <code>{cursorGlobal}</code>, or <code>{cursorProject}</code> in a project. Claude Desktop: <code>{desktop}</code>. Other apps use the same <code>{shape}</code> shape.",
      change: "To change a limit later, replace this entry and restart the app.",
    },
    shell: "Starts the bridge in a terminal, to test your setup.",
    empty: "Your setup appears here once nothing is missing.",
    keyCommand: {
      title: "Key command",
      line: "Saves a new key as <code>{path}</code>, readable only by you. It never overwrites a key. Needs Node.js {node} or newer; on Windows, use WSL.",
      fullPath: "Prints the full path of the key file:",
      fullPathLabel: "the command that prints the full path",
    },
    settingsTitle: "Options",
    network: {
      label: "Network",
      testnet: "Test network",
      mainnet: "Mainnet",
      mainnetBody: "Tokens on Casper mainnet have value, so keep the limits small. Use a seller listed on <link>Paid tools</link>, or one you trust.",
      planned: "Casper mainnet is not open yet. Mainnet tools will be listed on <link>Paid tools</link> when they go live.",
    },
    keyPath: {
      label: "Key file",
      hint: "Where the key command saved the key.",
    },
    keyType: {
      label: "Key type",
      ed25519: "For keys that start with 01, like the one the key command makes.",
      secp256k1: "For keys that start with 02.",
    },
    decimals: {
      label: "Token decimals",
      hint: "9 for Wrapped CSPR and CX402.",
    },
    pins: {
      label: "Tool pin file",
      hint: "Leave it empty for <code>{default}</code>. If a paid tool changes, the bridge blocks it until you review it.",
    },
    serverName: {
      label: "Name in your app",
      hint: "Written as {name}.",
    },
    optOuts: {
      title: "Turn off a check",
      intro: "The bridge does not start without sellers, tokens and both limits. Turn one off only if you mean it.",
      anySeller: {
        label: "Pay any seller, in any token",
        warning: "Your agent then pays whoever asks, in whatever token they ask for.",
        notNeeded: "Not needed: sellers and tokens are filled in.",
      },
      unlimited: {
        label: "No spending limit",
        warning: "Your agent then keeps paying until the key is empty.",
        notNeeded: "Not needed: both limits are filled in.",
      },
    },
    honest: {
      title: "What the limits are, and are not",
      items: {
        bridge: "The bridge, a small CasCet program on your computer, checks the limits. No contract does.",
        session: "The session total starts again when the bridge restarts.",
        ceiling: "The real ceiling is what the key holds, so fund it with only what you are happy to spend.",
      },
    },
    pinNote: "Every command here uses {version}; version 0.1.0 ignores these limits.",
    docs: "Read the setup guide on GitHub",
  },

  /** Notes under the setup, worded for people; lib/connect-config.ts keeps the developer wording. */
  warnings: {
    noSellers: "Add who your agent can pay, or turn off that check in the setup details.",
    noSellersOptedOut: "Any seller: your agent pays whoever asks.",
    noTokens: "Add which token your agent pays in, or turn off that check in the setup details.",
    noTokensOptedOut: "Any token: a seller could ask for a more valuable token this key holds, and it would be paid.",
    noLimit: "Set the {which} limit, or turn off that check in the setup details.",
    noLimitOptedOut: "No {which} limit: your agent keeps paying until the key is empty.",
    which: { perCall: "per-call", session: "session" },
    perCallOverSession: "Most per call is above most per session, so the session limit comes first.",
    sessionPerToken: "The session limit counts each token on its own. Allow one token to keep one total.",
    sessionAnyToken: "With any token allowed, the session limit sets no overall total.",
    mainnet: "Mainnet tokens have real value. Start with small limits and a key that holds little.",
    localHttp: "This address is on your own computer, so the setup works only here.",
    keyPathRelative: "Use the full path of the key file, starting with /.",
    pinPathRelative: "Use a full path for the tool pin file, or leave it empty for {default}.",
  },
};

export type ConnectDictionary = typeof connect;
