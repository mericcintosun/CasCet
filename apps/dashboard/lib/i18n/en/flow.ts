/**
 * Strings of the home page's payment flow diagram (components/pages/home/flow, section #how-it-works) in English:
 * the source of FlowDictionary. Plain words for a first-time visitor: no protocol names, no amounts. The section's
 * title and the three step captions come from home.how (homeView); the replay button reads common.ui.replay.
 */
export const flow = {
  /** Accessible name of the diagram. */
  label: "How a paid call works",
  /** Accessible name of the list of the three steps beside the diagram (each one plays the diagram from there). */
  stepsLabel: "Three steps",
  /** One line under the canvas until a run has an outcome. */
  hint: "Tap or point at any part to see what it does.",
  controls: {
    /** Accessible name of the paid/blocked toggle. */
    label: "Show a call",
    paid: "Paid call",
    refused: "Blocked call",
    /** The pause button of the auto-playing diagram. */
    pause: "Pause",
    play: "Play",
  },
  /** The four parts of the diagram. `note` is the one line of the part's popover; CasCet's label is its name. */
  nodes: {
    agent: {
      label: "Your AI agent",
      note: "It uses tools as usual. Some of them cost a little per use.",
    },
    cascet: {
      note: "Runs on your computer and checks every price against your limits before it pays.",
    },
    tool: {
      label: "The paid tool",
      note: "A tool someone else runs, with a small price per use.",
    },
    casper: {
      label: "Casper test network",
      note: "Every payment is recorded here, in public. Today it is a test network; mainnet is not open yet.",
    },
  },
  /** The four limits on CasCet, in the order it checks them. */
  limits: {
    payTo: "Who it can pay",
    asset: "Which token",
    perCall: "Most per call",
    perSession: "Most per session",
  },
  /** What a checklist row's mark means, for screen readers (the mark itself is ✓, ✗ or a dash). */
  check: {
    waiting: "not checked yet",
    pass: "OK",
    fail: "blocked",
    skip: "not checked",
  },
  /** The line under the canvas when a run ends. */
  outcome: {
    paid: "Paid. The tool answers, and the payment is recorded on Casper.",
    refused: "Blocked: over your per-call limit. Nothing was paid.",
  },
};

export type FlowDictionary = typeof flow;
