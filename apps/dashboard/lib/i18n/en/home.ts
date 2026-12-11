/**
 * Home page strings in English: the source of HomeDictionary. Owner rule of 2026-12-11 22:30: no technical details,
 * plain words a non-developer can follow, one short sentence per idea. No env names, raw amounts, protocol names or
 * dates. Markup: <em> = the quiet second half of a two-tone heading (the h1's is the one gradient phrase),
 * <term>key|shown text</term> = a glossary word (lib/glossary.ts), used at most once on the page.
 */
export const home = {
  meta: {
    title: "CasCet · Agent payments, under control",
    description:
      "Let your AI agent pay for the tools it uses, within limits you set. It runs on the Casper test network today; mainnet is not open yet.",
  },
  /** The page's one h1 (beat 1 of the intro). */
  heading: "Let your AI agent pay, <em>without losing control.</em>",

  hero: {
    lead: "Your agent pays for the tools it needs, a little at a time, and never more than you allow.",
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
    lead: "You set the limits once. CasCet checks every payment against them.",
    tagYou: "You",
    tagAgent: "Your agent",
    /** The captions of the flow diagram, in order (plain text). */
    steps: {
      limits: { title: "Set your limits", body: "Choose who your agent can pay and how much." },
      ask: { title: "Your agent finds a paid tool", body: "Some tools charge a few cents each time they are used." },
      check: { title: "CasCet checks, then pays", body: "If the price fits your limits, it pays. If not, nothing is paid." },
    },
  },

  limits: {
    title: "Four limits, checked <em>before every payment</em>",
    lead: "Change a limit, then make a call and watch what happens.",
    /** The four limits in the order CasCet checks them (the playground's rows). */
    items: {
      payTo: { title: "Who it can pay", body: "Only the sellers you pick." },
      assets: { title: "Which token", body: "Only the tokens you pick." },
      perCall: { title: "Most per call", body: "The most one call may cost." },
      perSession: { title: "Most per session", body: "The most it may spend in total." },
    },
  },

  sellers: {
    title: "Sell your tools to AI agents",
    lead: "Put a price on each tool and get paid every time an agent uses it.",
    howSelling: "How selling works",
    /** Three plain facts beside the heading. */
    points: {
      code: { title: "No code changes", body: "Your tools stay as they are." },
      price: { title: "You set the price", body: "You choose what each call costs, in dollars." },
      paid: { title: "Paid straight to you", body: "CasCet never holds the money." },
    },
    partners: {
      title: "We are looking for three design partners.",
      body: "We help you set it up and choose your prices.",
    },
  },

  faq: {
    title: "Questions",
    /** Under the title: the one link to the docs on GitHub, for the details. */
    more: "More answers, with every setting, are in the <link>docs</link>.",
    items: {
      spendMore: {
        q: "Can my agent spend more than I allow?",
        a: "No: CasCet blocks every payment that breaks one of your limits. Keep only what you are willing to spend in your agent's wallet.",
      },
      code: {
        q: "Do I need to write code?",
        a: "No. The setup page gives you one line to copy into your AI app.",
      },
      agents: {
        q: "Which AI apps does it work with?",
        a: "Claude Code, Claude Desktop, Cursor and other apps that can use outside tools.",
      },
      payWith: {
        q: "What does my agent pay with?",
        a: "Today, test tokens on the Casper test network. They have no value, and mainnet is not open yet.",
      },
      fee: {
        q: "Does CasCet hold my money?",
        a: "No. Each payment goes straight from your agent to the seller, with no fees during the pilot.",
      },
    },
  },

  closing: {
    title: "Give your agent a budget, <em>not your wallet.</em>",
    body: "Try it on the <term>testnet|Casper test network</term>, where tokens have no value. Mainnet is not open yet.",
    readCode: "Read the code",
    follow: "Follow the build",
    xLabel: "CasCet on X",
    githubLabel: "CasCet on GitHub",
  },
};

export type HomeDictionary = typeof home;
