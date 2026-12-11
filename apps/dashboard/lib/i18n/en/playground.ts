/**
 * Strings of the home page's limits playground (components/pages/home/playground) in English: the source of
 * PlaygroundDictionary. The four limits' titles, bodies and env vars come from home.limits.items (homeView);
 * tool ids, token symbols, amounts and the bridge's refusal line come from code (lib/playground) and stay English.
 * {name} = a value the code fills in, already formatted for the language.
 */
export const playground = {
  /** Accessible name of the whole instrument, and its visible name in the panel's top bar. */
  label: "Limits playground",
  /** The badge on the panel. Nothing in the playground pays or signs anything. */
  simulation: "Simulation · no payment is made",
  /** Under the panel: what the decisions are based on. */
  fidelity: "The same four checks as the real bridge, in the same order, with the same refusal text.",
  /** Puts the four limits back to their starting values. */
  reset: "Reset the limits",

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
    /** Unit after a budget field. */
    unit: "tokens",
    /** Accessible name of a budget field: {limit} = the limit's title, {unit} = the unit above. */
    fieldLabel: "{limit}, in {unit}",
    /** A budget field that is not a number above zero. */
    invalidAmount: "Enter an amount above zero.",
  },

  /** The three sample sellers (lib/playground/scenario.ts). */
  sellers: {
    data: "Data tools",
    research: "Research desk",
    lookalike: "Look-alike",
  },

  /** The track a call travels along: agent → bridge (the four gates) → paid tool. */
  track: {
    agent: "Your agent",
    bridge: "CasCet bridge",
    /** The tool end of the track before the first call. */
    tool: "Paid tool",
  },

  session: {
    title: "Agent session (simulated)",
    /** Above the call buttons. */
    callsTitle: "Make a call",
    /** Accessible name of a call button: {tool} = the tool id, {price} = "5.85 WCSPR". */
    callLabel: "Call {tool} from {seller} for {price}",
    /** The log of the bridge's decisions. */
    logTitle: "What the bridge decided",
    logEmpty: "No calls yet. Make one and watch the bridge decide.",
    paid: "Paid {price}",
    refused: "Refused by “{limit}”",
    budgetTitle: "Session budget",
    /** Beside the budget title: the meters show what is left, one per token. */
    budgetHint: "Left per token",
    /** The meter's value for screen readers. */
    budgetLeft: "{left} of {total} left",
    budgetOff: "No session cap",
    /** A token's spending when there is no session cap: {amount} = "17.55". */
    spent: "{amount} spent",
    newSession: "Start a new session",
  },

  prices: {
    /** {time} = when the public test gateway's prices were read. */
    live: "Test tool prices read from the public test gateway on {time}.",
    fallback: "Test tool prices of the last check: the gateway could not be read just now.",
  },
};

export type PlaygroundDictionary = typeof playground;
