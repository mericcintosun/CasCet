/**
 * Strings of the home page's limits playground (components/pages/home/playground) in English: the source of
 * PlaygroundDictionary. The four limits' titles, bodies and env vars come from home.limits.items (homeView);
 * tool ids, token symbols, amounts and the bridge's refusal line come from code (lib/playground) and stay English.
 * {name} = a value the code fills in, already formatted for the language.
 */
export const playground = {
  /** Accessible name of the whole instrument. */
  label: "Limits playground",
  /** The badge on the panel. Nothing in the playground pays or signs anything. */
  simulation: "Simulation · no payment is made",

  limits: {
    title: "Your limits",
    /** The on/off switch of one limit, for screen readers: {limit} = the limit's title. */
    switchLabel: "Check “{limit}”",
    /** Under a limit that is switched off. */
    off: {
      payTo: "Off: the bridge would pay any seller.",
      assets: "Off: the bridge would pay in any token.",
      perCall: "Off: no single price is too high.",
      perSession: "Off: nothing caps the session total.",
    },
    /** Under an allowlist with nothing selected. */
    emptyList: "Nothing selected: every call is refused.",
    /** Unit after a budget input. */
    unit: "tokens",
    /** A budget input that is not a number above zero. */
    invalidAmount: "Enter an amount above zero.",
  },

  /** The three sample sellers (lib/playground/scenario.ts). */
  sellers: {
    data: "Data tools",
    research: "Research desk",
    lookalike: "Look-alike",
  },

  session: {
    title: "Agent session (simulated)",
    /** Above the call buttons. */
    callsTitle: "Make a call",
    /** On a call button: {tool} in code style, {price} = "5.85 WCSPR". */
    call: "{tool} for {price}",
    /** The seller under a call button. */
    seller: "Seller: {seller}",
    /** Accessible name of a call button. */
    callLabel: "Call {tool} from {seller} for {price}",
    /** The log of the bridge's decisions. */
    logTitle: "What the bridge decided",
    logEmpty: "No calls yet. Make one and watch the bridge decide.",
    paid: "Paid {price}",
    refused: "Refused by “{limit}”",
    budgetTitle: "Session budget",
    budgetLeft: "{left} of {total} left",
    budgetOff: "No session cap",
    newSession: "Start a new session",
    reset: "Reset the limits",
  },

  prices: {
    /** {time} = when the public test gateway's prices were read. */
    live: "Test tool prices read from the public test gateway at {time}.",
    fallback: "Test tool prices of the last check: the gateway could not be read just now.",
  },
};

export type PlaygroundDictionary = typeof playground;
