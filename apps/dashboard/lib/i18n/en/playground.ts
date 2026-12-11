/**
 * Strings of the home page's limits playground (components/pages/home/playground) in English: the source of
 * PlaygroundDictionary. Plain words only (owner rule of 2026-12-11): no tool ids, setting names or program text.
 * The four limits' titles and notes come from home.limits.items. {name} = a value the code fills in.
 */
export const playground = {
  /** Accessible name of the whole instrument, and its visible name in the panel's top bar. */
  label: "Limits playground",
  /** The badge on the panel. Nothing in the playground pays anything. */
  simulation: "Simulation · no money moves",
  /** Puts the limits back to their starting values and clears the calls. */
  startOver: "Start over",

  limits: {
    title: "Your limits",
    /** Under a list with nothing selected. */
    emptyList: "Nothing picked: every call is blocked.",
  },

  /** The three sample sellers (lib/playground/scenario.ts). */
  sellers: {
    data: "Data tools",
    research: "Research desk",
    unknown: "Unknown seller",
  },

  /** The two sample tokens. */
  tokens: {
    wcspr: "WCSPR",
    other: "Another token",
  },

  /** The sample tools, in plain words. */
  tools: {
    cspr: "CSPR price",
    gold: "Gold price",
    yields: "Staking yields",
    report: "Research report",
  },

  /** The path a call travels: agent → CasCet (the four checks, named by the product name in code) → paid tool. */
  track: {
    agent: "Your agent",
    /** The tool end of the path before the first call. */
    tool: "Paid tool",
  },

  session: {
    title: "Your agent",
    /** Above the call buttons. */
    callsTitle: "Make a call",
    /** Accessible name of a call button. */
    callLabel: "Call {tool} from {seller}: {price}, paid in {token}",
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
    /** Beside the meter, and its value for screen readers: {left} = "$0.03", {total} = "$0.05". */
    budgetLeft: "{left} of {total}",
  },
};

export type PlaygroundDictionary = typeof playground;
