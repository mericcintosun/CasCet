/**
 * Strings every page shares, in English: the source of the dictionary type (CommonDictionary).
 * Rules: plain strings only (no functions, so any slice can be a client component's prop); "{name}" is a
 * value the code fills in with format(); "<em>…</em>", "<link>…</link>" are parts the component renders
 * with rich(). URLs, commands, ids and numbers stay in lib/ (site.ts, gateways.ts…), never in here.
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

  /** Header and mobile menu. Hrefs live in components/site-nav.ts. */
  nav: {
    label: "Main",
    homeLabel: "CasCet home",
    howItWorks: "How it works",
    tools: "Paid tools",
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

  /** Lines several pages repeat word for word. Owner-approved wording (2026-12-11): do not paraphrase. */
  facts: {
    tagline: "Agent payments, under control",
    feeLine: "No fees during the pilot: payments go straight from the buyer to the seller.",
    securityLine: "Internal security reviews, not externally audited",
    testToken: "CX402 (CasCet test token)",
    csprUsdLine: "csprUSD is still in development, with no confirmed mainnet launch date or timeline.",
    partners: "We are looking for three design partners (January to March 2027).",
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
    product: {
      title: "Product",
      howItWorks: "How it works",
      tools: "Paid tools",
      sell: "Sell your tools",
    },
    developers: {
      title: "Developers",
      docs: "Docs",
      npm: "@cascet/cli on npm",
      spec: "x402-MCP spec",
      releaseNotes: "Release notes v{version}",
      security: "Security policy",
    },
    contact: {
      title: "Contact",
      x: "X {handle}",
      issues: "GitHub issues",
      securityReports: "Security reports: privately, as <link>SECURITY.md</link> describes",
    },
    socialLabel: "CasCet elsewhere",
    credentialsLabel: "Credentials",
    license: "Apache-2.0 · Built on Casper",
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
