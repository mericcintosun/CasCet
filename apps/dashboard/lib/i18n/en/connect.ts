/**
 * /connect strings in English: the source of ConnectDictionary (copy deck §3, design-v5.md §9 /connect).
 * Values, paths, env vars, commands and amounts come from lib/ through {placeholders}; product names that read
 * the same in every language (Claude Code) are rendered from code, not from here.
 */
export const connect = {
  meta: {
    title: "Set your agent's spending limits",
    description:
      "Choose who your AI agent may pay, in which token and how much, then copy one line into Claude Code, Cursor or another MCP app.",
  },
  heading: "Set your agent's spending limits",

  header: {
    lead: "Choose who your agent may pay, in which token and how much. Then copy one line into Claude Code or Cursor.",
    privacy: "Everything runs in your browser. Nothing is sent anywhere.",
    start: "Go to the setup",
    loading: "Loading the form…",
  },

  /** The strip under the title: three things to do once, before the setup. */
  preflight: {
    title: "Before you start",
    lead: "Three things to do once.",
    why: "Why?",
    whyLabel: "Why: {title}",
    key: {
      title: "Make a key just for your agent",
      line: "One command saves a new key as <code>{path}</code>, readable only by you.",
      why: "It never overwrites an existing key, and it prints the key's public key. It needs Node.js and works on macOS and Linux; on Windows, use WSL.",
      copyLabel: "the key command",
    },
    fund: {
      title: "Fund it with only what you are willing to spend",
      line: "On testnet, request test tokens for the public key the command printed.",
      why: "You need none to see your first refusal, and the key needs no CSPR for network fees. Casper mainnet is not live yet; there, payments will use official Wrapped CSPR.",
    },
    keep: {
      title: "Keep the key away from your agent",
      line: "Keep the key file outside every project folder, as <code>{dir}</code> is.",
      why: "The bridge reads the key; your agent never needs to.",
      alert: "The bridge cannot protect a key your agent can read.",
    },
  },

  /** The setup stepper: five steps, free to visit in any order. */
  steps: {
    title: "Five steps, <em>one line to copy</em>",
    lead: "Each step starts filled in for the public test gateway. Change anything and your setup updates as you type.",
    navLabel: "Setup steps",
    count: "Step {n} of {total}",
    next: "Next: {step}",
    back: "Back",
    finish: "Go to your setup",
    states: {
      ready: "ready",
      warning: "read the note",
      pending: "converting a key",
      missing: "needs input",
    },
    notSet: "not set",
    gateway: {
      label: "Gateway",
      title: "Gateway",
      lead: "The paid tool server your agent calls, and the network it pays on.",
    },
    key: {
      label: "Key",
      title: "Your agent's key",
      lead: "The key file the bridge signs payments with.",
    },
    limits: {
      label: "Limits",
      title: "Limits",
      lead: "The bridge checks every payment request against these limits. If one fails, it signs nothing, and your agent gets an error instead of a charge.",
      summary: "{perCall} a call · {session} a session",
    },
    tokens: {
      label: "Tokens",
      title: "Tokens",
      lead: "The tokens your agent may pay in.",
      summaryMany: "{count} tokens",
    },
    client: {
      label: "Your app",
      title: "Where the bridge runs",
      lead: "Pick your MCP app. Your setup on the side changes with it.",
    },
  },

  /** Names the builder shows for registry values (lib/gateways.ts keeps the English originals). */
  names: {
    testnet: "Casper testnet",
    mainnet: "Casper mainnet",
    wcsprTestnet: "Wrapped CSPR (official, testnet)",
    wcsprMainnet: "Wrapped CSPR (official)",
    cx402: "CX402 (CasCet test token)",
    publicTestName: "CasCet public test gateway",
    publicTestTab: "Public test gateway",
  },

  gateway: {
    tabsLabel: "Choose a gateway",
    tabOther: "Another gateway",
    otherLine: "Any gateway, by its MCP address.",
    listed: {
      runBy: "Run by {operator} on {network}.",
      runByTestnet: "Run by {operator} on {network}, paid in test tokens with no value.",
      prices: "{summary}, read {date}.",
      summary: "{count} paid tools, {min} to {max} {symbol} a call",
      pricesUnread: "Its prices could not be read just now.",
      seeTools: "See its tools and live checks",
      filled: "Every step is filled in for this gateway.",
      skip: "Skip to your setup",
    },
    url: {
      label: "Gateway URL",
      hint: "The gateway's MCP address: https://… for a remote gateway, plain http only on this computer (localhost).",
    },
    network: {
      label: "Network",
      testnet: "Testnet",
      mainnet: "Mainnet",
      mainnetBody:
        "Tokens on {network} have value, so keep the limits small. Enter the URL of a gateway listed on <link>Paid tools</link>, or of one you trust.",
      planned: "Casper mainnet is not live yet. Mainnet gateways will be listed on <link>Paid tools</link> when they go live.",
      note: "<code>{env}</code>. The bridge refuses a payment on any other network.",
    },
    prefill: {
      title: "Prefilled from the link you opened",
      body: "The link filled in these fields under Another gateway: {fields}. Check every seller, token and limit before you copy anything: a link decides where your agent's payments may go.",
      mainnetUnlisted: "It also asked for mainnet, which this page does not set up until a mainnet gateway is listed.",
      mainnetListed: "It also asked for mainnet. This page always starts on testnet; switch to mainnet yourself only if you mean to.",
      confirm: "I have checked them",
      fields: {
        gatewayUrl: "gateway URL",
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
      label: "Seller accounts",
      hint: "One per line: a seller's account hash (<code>00…</code> or <code>account-hash-…</code>) or public key (<code>01…</code> or <code>02…</code>, converted here). A contract package (<code>hash-…</code>) cannot be paid.",
      unnamed: "Seller account",
      converted: "converted from {key}",
      converting: "converting…",
      retry: "Retry",
      contractPackage:
        "contract packages cannot be paid: cascet connect only allowlists account hashes (casper-x402 1.0.0 settles to account hashes); enter the seller's account hash",
    },
    tokens: {
      label: "Tokens",
      hint: "One token package per line, <code>hash-…</code> or 64 hex characters. Allow one token, so the session limit is one total.",
      unlisted: "Unlisted token",
      otherNetwork: "a {tokenNetwork} token, so no payment on {network} can use it",
      suggest: "The official token on {network}: <strong>{label}</strong>.",
      suggestWithNote: "The official token on {network}: <strong>{label}</strong>, {note}.",
      mainnetNote: "pilot only, not yet proven",
      add: "Add",
      addAria: "Add {label}",
    },
    perCall: { label: "Most per call" },
    perSession: { label: "Most per session" },
    unitSr: ", in {unit}",
    unitTokens: "tokens",
    writtenAs: "written as {raw}",
    example: "In {unit}, for example {example}.",
    sessionLine: "A session lasts while the bridge runs; restarting it starts a new total.",
    hints: {
      belowAllTestnet:
        "{cap} is below every price on this gateway, so your first call is refused. That is the limit working. Got test tokens? Set {enough}, replace your setup with the new line, and ask again.",
      belowAllMainnet:
        "{cap} is below every price on this gateway, so your first call is refused. That is the limit working. Set {enough}, replace your setup with the new line, and ask again.",
      allPass: "Every tool on this gateway costs {max} or less, so this limit lets each call through.",
      someAboveOne: "{above} of the {total} tools on this gateway costs more than {cap}, so calls to it are refused.",
      someAboveMany: "{above} of the {total} tools on this gateway cost more than {cap}, so calls to them are refused.",
      tokensNone: "This gateway accepts none of these tokens, so every paid call is refused.",
      decimals: "{token} has {tokenDecimals} decimals, but the limits are converted with {decimals}. Set Token decimals under Advanced to {tokenDecimals}.",
      rate: "Dollar amounts use the seller's rate of {rate} {symbol} per US dollar, read {date}.",
      rateNoDate: "Dollar amounts use the seller's rate of {rate} {symbol} per US dollar.",
    },
    amountErrors: {
      decimalsRange: "token decimals must be 0-18",
      notNumber: "enter a positive number such as 0.5",
      tooManyDecimals: "this token has {decimals} decimals; use at most {decimals} digits after the point",
      notPositive: "must be greater than zero",
      tooLarge: "too large",
    },
    /** The per-call limit drawn against the listed gateway's live prices. */
    ruler: {
      title: "Your limit against the live prices",
      sliderLabel: "Most per call, in {unit}",
      passes: "passes",
      refused: "refused",
      toolsLabel: "Tools on this gateway",
      sessionRange: "{session} a session pays for {low} to {high} calls.",
      sessionCalls: "{session} a session pays for {count} calls.",
      sessionOne: "{session} a session pays for one call.",
      sessionNone: "{session} a session is below every price a call may pay, so the first paid call is refused.",
    },
  },

  setup: {
    title: "Your setup",
    keyPath: {
      label: "Key file",
      hint: "Where the key command saved the key. The two commands write ~ as $HOME; the JSON needs the full path.",
    },
    fill: {
      title: "Fill in the form to get your setup",
      stillNeeded: "Still needed:",
      cannotStart: "cascet connect does not start without them. To leave one out on purpose, use Opt-outs under Advanced in the Limits step.",
      fields: {
        gatewayUrl: "gateway URL",
        sellers: "seller accounts",
        sellersConverting: "seller accounts (converting)",
        tokens: "tokens",
        decimals: "token decimals (Advanced)",
        perCall: "most per call",
        perSession: "most per session",
        pins: "tool pin file (Advanced)",
        keyFile: "key file",
      },
    },
    ready: {
      title: "Your limits are set",
      body: "The bridge pays only these sellers, in these tokens, up to these amounts.",
    },
    tabs: {
      label: "Where to add the bridge",
      json: "Cursor and other apps",
      shell: "Shell",
    },
    claude: {
      copyLabel: "the Claude Code command",
      run: "Run it in a terminal. It adds the bridge to Claude Code for the folder you run it in. To use it in every project, add <code>{scopeFlag}</code> after <code>{addCmd}</code>.",
      change:
        "To change a limit later, run <code>{removeCmd}</code> (add <code>{scopeFlag}</code> if you used it), run the new line, then start a new Claude Code session.",
    },
    json: {
      keyTitle: "Enter the full path to your key file",
      keyNoteHome:
        "Cursor, Claude Desktop and other MCP apps do not expand ~, so the JSON needs the full path. Run <code>{command}</code> in a terminal and paste what it prints into Key file.",
      keyNoteOther:
        "Cursor, Claude Desktop and other MCP apps start the bridge in a folder of their own, so the JSON needs the full path to the key file, starting with /. Enter it in Key file.",
      copyLabel: "the MCP config",
      pathCopyLabel: "the command that prints the full path",
      where:
        "Cursor: add it to <code>{cursorGlobal}</code>, or to <code>{cursorProject}</code> in a project. Claude Desktop: <code>{desktop}</code>. Claude Code also reads it from <code>{mcpJson}</code> in a project. Other MCP apps use the same <code>{shape}</code> shape; if your file has one already, add this entry to it.",
      change: "To change a limit later, replace this entry with the new one and restart the app.",
    },
    shell: {
      copyLabel: "the shell command",
      note: "Starts the bridge in a terminal: to test your setup, or for an app that takes a command line.",
    },
    tryIt:
      "Then ask your agent: “What is the CSPR price?” If the price is above your per-call limit, the bridge refuses the call and signs nothing: that is the limit working.",
    pinNote: "0.1.0 is deprecated on npm and ignores these limits; every command here pins {version}.",
    honest: {
      title: "What these limits are, and are not",
      items: {
        bridge: "The bridge on your machine enforces the limits, not a contract.",
        session: "The session total starts again when the bridge restarts.",
        ceiling: "The hard ceiling is the balance of the key, so fund it with only what you are willing to spend.",
      },
    },
  },

  /** The live setup next to the steps. */
  preview: {
    copy: "Copy",
    copied: "Copied",
    expand: "Show the whole setup",
    collapse: "Show less",
    empty: "Your setup appears here once nothing is missing.",
    goTo: "Go to {step}",
  },

  warnings: {
    noSellers:
      "No seller accounts: cascet connect refuses to start without CASCET_ALLOWED_PAYTO. Add the seller's account hash, or opt out under Advanced.",
    noSellersOptedOut:
      "No seller accounts: with CASCET_ALLOW_ANY_SELLER=1 the bridge pays any seller that a gateway, or anyone in between, names in a payment request.",
    noTokens:
      "No tokens: cascet connect refuses to start without CASCET_ALLOWED_ASSETS. Add the token's package hash, or opt out under Advanced.",
    noTokensOptedOut: "No tokens: a hostile gateway can ask to be paid in a more valuable token that this key holds, and the bridge signs it.",
    noLimit:
      "No {which} limit: cascet connect refuses to start without CASCET_MAX_PER_CALL and CASCET_MAX_SESSION. Set both, or opt out under Advanced.",
    noLimitOptedOut: "No {which} limit: with CASCET_ALLOW_UNLIMITED_BUDGET=1 the bridge keeps paying until the key's balance is gone.",
    which: { perCall: "per-call", session: "session" },
    perCallOverSession: "Most per call is larger than most per session, so the session limit applies first.",
    sessionPerToken:
      "The session limit applies to each token on its own, as {raw} raw units: with {count} tokens allowlisted, one running bridge can pay up to that in every one of them in a session, and for a token with fewer decimals it is more whole tokens. Allow one token to keep the total within the limit.",
    sessionAnyToken:
      "The session limit applies to each token on its own, and with no tokens listed the bridge pays in any token: the limit bounds no total.",
    mainnet:
      "Mainnet: every paid call spends tokens that have value from this key. Start with small limits and a key that holds only what you are willing to spend.",
    localHttp: "Local gateway: plain http is accepted on this machine only. A remote gateway must use https.",
    keyPathRelative: "The key file path is relative, so it depends on the folder the bridge starts in. Use the full path, starting with /.",
    pinPathRelative:
      "The tool pin file path is relative, so it depends on the folder the MCP app starts the bridge in. Use a full path or ~/…, or leave it empty for the default ({default}).",
  },

  /** The settings each step keeps under its "Advanced" disclosure. */
  advanced: {
    title: "Advanced",
    values: { none: "none", countOn: "{count} on" },
    keyType: {
      trigger: "Key type",
      ed25519: "Public keys that start with 01, like the key the command above makes. The default.",
      secp256k1: "Public keys that start with 02. Adds <code>{env}</code>.",
    },
    decimals: {
      trigger: "Token decimals",
      label: "Decimals",
      hint: "9 for Wrapped CSPR and CX402. The limits are converted to the token's smallest unit with it.",
    },
    pins: {
      trigger: "Tool pin file",
      hint: "Leave it empty for <code>{default}</code>. The bridge remembers each paid tool there. If a tool changes, it is refused until you review it and pass <code>{flag}</code> with the digest the bridge logs.",
    },
    serverName: {
      trigger: "Name in your MCP app",
      hint: "What Claude Code, Cursor or your MCP app calls the bridge. Written as {name}.",
    },
    optOuts: {
      trigger: "Opt-outs",
      intro:
        "cascet connect refuses to start without seller accounts, tokens and both limits. Opt out only if you mean it; the opt-out is written into your setup, where you can see it.",
      anySeller: {
        label: "Allow any seller and token",
        warning: "The bridge then pays whatever seller and token a gateway's payment request names.",
        notNeeded: "Not needed: seller accounts and tokens are filled in.",
      },
      unlimited: {
        label: "Allow an unlimited budget",
        warning: "The bridge then keeps paying until the key's balance is gone.",
        notNeeded: "Not needed: both limits are filled in.",
      },
    },
  },
};

export type ConnectDictionary = typeof connect;
