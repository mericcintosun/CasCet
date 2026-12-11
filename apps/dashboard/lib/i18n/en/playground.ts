/**
 * Strings of the home page's limits playground (components/pages/home/playground) in English: the source of
 * PlaygroundDictionary. Plain words only (owner rule of 2026-12-11): no tool ids, env names or refusal text.
 * The four limits' titles and notes come from home.limits.items. {name} = a value the code fills in.
 */
export const playground = {
  /** Accessible name of the whole instrument, and its visible name in the panel's top bar. */
  label: "Limits playground",
  /** The badge on the panel. Nothing in the playground pays anything. */
  simulation: "Simulation · no money moves",
  /** Puts the four limits back to their starting values. */
  reset: "Reset",

  limits: {
    title: "Your limits",
    /** The on/off switch of one limit, for screen readers: {limit} = the limit's title. */
    switchLabel: "Check “{limit}”",
    /** Under a limit that is switched off. */
    off: {
      payTo: "Off: it would pay any seller.",
      assets: "Off: it would pay in any token.",
      perCall: "Off: no price is too high.",
      perSession: "Off: no total limit.",
    },
    /** Under a list with nothing selected. */
    emptyList: "Nothing picked: every call is blocked.",
    /** Unit after an amount field. */
    unit: "tokens",
    /** Accessible name of an amount field: {limit} = the limit's title, {unit} = the unit above. */
    fieldLabel: "{limit}, in {unit}",
    /** An amount field that is not a number above zero. */
    invalidAmount: "Enter an amount above zero.",
  },

  /** The three sample sellers (lib/playground/scenario.ts). */
  sellers: {
    data: "Data tools",
    research: "Research desk",
    lookalike: "Look-alike",
  },

  /** How the page names the two sample tokens. */
  tokens: {
    wcspr: "WCSPR",
    cx402: "Test token",
  },

  /** The sample tools, by tool id, in plain words. */
  tools: {
    get_cspr_market_data: "CSPR price",
    get_rwa_price: "Gold price",
    get_defi_yields: "Staking yields",
    deep_research_report: "Research report",
  },

  /** The path a call travels: agent → CasCet (the four checks, named by the product name in code) → paid tool. */
  track: {
    agent: "Your agent",
    /** The tool end of the path before the first call. */
    tool: "Paid tool",
  },

  session: {
    title: "Your agent (simulated)",
    /** Above the call buttons. */
    callsTitle: "Make a call",
    /** Accessible name of a call button. */
    callLabel: "Call {tool} from {seller} for {price}",
    /** The list of outcomes. */
    logTitle: "What happened",
    logEmpty: "No calls yet. Make one above.",
    paid: "Paid {price}",
    /** Why a call was blocked, by limit. */
    blocked: {
      payTo: "Blocked: not a seller you allow",
      assets: "Blocked: not a token you allow",
      perCall: "Blocked: over your per-call limit",
      perSession: "Blocked: session limit reached",
    },
    budgetTitle: "Left this session",
    /** The meter's value for screen readers. */
    budgetLeft: "{left} of {total} left",
    budgetOff: "No session limit",
    /** A token's spending when there is no session limit: {amount} = "17.55". */
    spent: "{amount} spent",
    newSession: "New session",
  },
};

export type PlaygroundDictionary = typeof playground;
