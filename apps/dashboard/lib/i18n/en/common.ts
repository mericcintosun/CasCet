/**
 * Strings every page shares, in English: the source of the dictionary type (CommonDictionary).
 * Rules: plain strings only (no functions, so any slice can be a client component's prop); "{name}" is a
 * value the code fills in with format(); "<em>…</em>", "<link>…</link>" are parts the component renders
 * with rich(). URLs, commands, ids, key caps and numbers stay in lib/ (site.ts, site-nav.ts…), never in here.
 * No `as const`: the literals widen to string, so the Turkish file may say something else.
 */
export const common = {
  meta: {
    title: "CasCet · Agent payments, under control",
    description:
      "CasCet lets AI agents pay for MCP tools on Casper, one call at a time over x402, within spending limits you set: which sellers, which tokens, how much per call and per session.",
    shareDescription: "Let your AI agent pay, without losing control. Pay-per-call MCP tools on Casper over x402, within limits you set.",
    shareImageAlt: "CasCet: let your AI agent pay, without losing control",
  },

  /** The header, the mobile menu and the footer's Product column. Hrefs live in lib/site-nav.ts. */
  nav: {
    label: "Main",
    homeLabel: "CasCet home",
    /** The trigger of the Product panel (desktop) and the heading of the same links in the mobile menu. */
    product: "Product",
    /** The Product links (lib/site-nav.ts PRODUCT_LINKS): a title and one line each. */
    items: {
      howItWorks: { title: "How it works", body: "Follow one payment from your agent to a paid tool." },
      playground: { title: "Limits playground", body: "Set four limits, then watch a simulated agent run into them." },
      tools: { title: "Paid tools", body: "Live prices and checks of the public test gateway." },
    },
    /** The featured tile of the Product panel, under cta.setLimits. */
    featured: "Choose who it may pay, in which token, and how much per call and per session.",
    sell: "Sell your tools",
    docs: "Docs",
    github: "GitHub",
    githubLabel: "CasCet on GitHub (opens in a new tab)",
  },

  /** The main button of the site (SET_LIMITS_HREF in lib/site.ts). */
  cta: {
    setLimits: "Set your agent's limits",
    setLimitsShort: "Set limits",
  },

  /** The Cmd+K / Ctrl+K command palette (components/site/command-palette.tsx). Key caps come from lib/command-palette.ts. */
  palette: {
    /** Dialog title and description, for screen readers. */
    title: "Search the site",
    description: "Go to a page or a section, or run an action. Arrow keys move, Enter opens.",
    placeholder: "Search pages, sections and actions…",
    empty: "Nothing matches “{query}”.",
    groups: {
      pages: "Go to",
      sections: "On this page",
      actions: "Actions",
      elsewhere: "Elsewhere",
    },
    pages: {
      home: "Home",
      connect: "Set your agent's limits",
      tools: "Paid tools",
      sell: "Sell your tools",
    },
    /** Sections of each page (lib/site-nav.ts PAGE_SECTIONS); FAQ answers are listed by their question. */
    sections: {
      howItWorks: "How it works",
      limits: "Limits playground",
      tryIt: "Try it on testnet",
      sellers: "For sellers",
      faq: "Questions",
      setup: "Setup",
      testnet: "Testnet gateways",
      publicTestGateway: "Public test gateway",
      mainnet: "Mainnet",
      howSellingWorks: "How selling works",
      apply: "Design partners",
      doItYourself: "Do it yourself",
    },
    actions: {
      /** {language} = the other language, named in itself ("Türkçe"). */
      language: "Switch to {language}",
      theme: {
        light: "Use the light theme",
        dark: "Use the dark theme",
        system: "Follow the system theme",
      },
      copyMcp: "Copy the test gateway's MCP URL",
      copied: "MCP URL copied",
    },
    elsewhere: {
      docs: "Docs",
      github: "Source code on GitHub",
      npm: "@cascet/cli on npm",
      x: "{handle} on X",
    },
    /** Marks the page you are on and the theme in use. */
    current: "Current",
    /** The key hints at the bottom of the palette, after each key cap. */
    hints: {
      move: "to move",
      open: "to open",
      close: "to close",
    },
  },

  /** Lines several pages repeat word for word. Owner-approved wording (2026-12-11): do not paraphrase. */
  facts: {
    tagline: "Agent payments, under control",
    feeLine: "No fees during the pilot: payments go straight from the buyer to the seller.",
    securityLine: "Internal security reviews, not externally audited",
    testToken: "CX402 (CasCet test token)",
    csprUsdLine: "csprUSD is still in development, with no confirmed mainnet launch date or timeline.",
    partners: "We are looking for three design partners.",
    becomePartner: "Become a design partner",
    replyTime: "We reply within two business days.",
    requestTestTokens: "Request test tokens",
    testTokensNote: "A maintainer sends a small amount of test tokens by hand.",
    cohort: "Casper Forward · Cohort 1",
    buildathon: "2nd place, Casper Agentic Buildathon 2026",
  },

  footer: {
    blurb: "Paid MCP tools on Casper, with spending limits for the AI agents that buy them.",
    navLabel: "Footer",
    /** Column headings. The Product column reuses nav and cta labels. */
    titles: {
      product: "Product",
      developers: "Developers",
      contact: "Contact",
    },
    developers: {
      docs: "Docs",
      npm: "@cascet/cli on npm",
      spec: "x402-MCP spec",
      releaseNotes: "Release notes v{version}",
      security: "Security policy",
    },
    contact: {
      x: "X {handle}",
      issues: "GitHub issues",
      securityReports: "Security reports: privately, as <link>SECURITY.md</link> describes",
    },
    socialLabel: "CasCet elsewhere",
    credentialsLabel: "Credentials",
    license: "Apache-2.0 · Built on Casper",
    /** The language and theme controls at the bottom of the footer. */
    preferencesLabel: "Site preferences",
  },

  /** Read by client components through I18nProvider (app/[lang]/layout.tsx). */
  ui: {
    skipToContent: "Skip to content",
    languageSwitch: { label: "Language" },
    menu: { label: "Menu" },
    theme: {
      label: "Theme: {current}. Switch to {next}",
      announce: "Theme: {current}",
      light: "light",
      dark: "dark",
      system: "system",
      systemResolved: "system ({resolved})",
      /** The three-way theme control of the mobile menu and the footer. */
      choice: {
        label: "Theme",
        light: "Light",
        dark: "Dark",
        system: "System",
      },
    },
    /** The buttons that open the command palette (header, menu, footer, 404): visible text and full name. */
    search: {
      text: "Search",
      label: "Search the site",
    },
    newTab: "(opens in a new tab)",
    /** The close button of a dialog, sheet or popover (Dialog/Sheet closeLabel). */
    close: "Close",
    /** Plays an animation again (TypedTerminal replayLabel, the flow diagram). */
    replay: "Replay",
    copy: {
      label: "Copy {what}",
      unavailable: "Copy {what}: not available",
      copied: "Copied {what}",
      blocked: "Copying was blocked; select the text instead",
    },
    gatewayStatus: {
      checking: "Checking",
      unavailable: "Status unavailable",
      operational: "Live",
      degraded: "Degraded",
      down: "Down",
      checkedAt: "checked {time}",
    },
    notFound: {
      title: "Page not found",
      body: "There is no page at this address. It may have moved when the site was simplified.",
      home: "Go to the home page",
      tools: "See the paid tools",
    },
    error: {
      title: "Something went wrong",
      body: "This page could not load. Try again; if it keeps failing, tell us on GitHub.",
      retry: "Try again",
      home: "Go to the home page",
      digest: "Error reference: {digest}",
    },
  },
};

export type CommonDictionary = typeof common;
