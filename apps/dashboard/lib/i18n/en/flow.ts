/**
 * Strings of the home page's payment flow diagram (components/pages/home/flow, section #how-it-works) in English:
 * the source of FlowDictionary. The section's title and the three step captions come from home.how (homeView);
 * the refusal line under the canvas is program output (refusalOutput in lib/home-view.ts) and stays English.
 * The Casper rail is labelled "Casper" by the component (a name, the same in every language); the replay button
 * reads common.ui.replay (useI18n()). Numbers, token symbols, HTTP codes and the tool name come from lib/flow.
 */
export const flow = {
  /** Accessible name of the diagram. */
  label: "How a paid tool call travels",
  /** Accessible name of the list of the three steps beside the diagram (each one plays the diagram from there). */
  stepsLabel: "The three steps of a paid call",
  /** One line under the canvas until a run has an outcome: the nodes explain themselves. */
  hint: "Hover, tap or tab to any part to see what it does.",
  controls: {
    /** Accessible name of the paid/refused toggle. */
    label: "Show a call",
    paid: "Paid call",
    refused: "Refused call",
    /** The pause button of the auto-playing diagram. */
    pause: "Pause",
    play: "Play",
  },
  /** The nodes. `note` is the one sentence of the node's popover. */
  nodes: {
    agent: {
      label: "Your agent",
      note: "Claude Code, Cursor or any MCP client. It calls a paid tool the way it calls any other tool.",
    },
    bridge: {
      label: "CasCet bridge",
      note: "Runs on your computer. It checks the price against your four limits and signs only what fits.",
    },
    gateway: {
      label: "Gateway",
      note: "Stands in front of the seller's tools. It names the price and lets the call through once it is paid.",
    },
    seller: {
      label: "Seller",
      note: "The MCP server with the paid tools. The payment goes straight to the seller's account.",
    },
    facilitator: {
      label: "Facilitator",
      note: "Checks the signed payment and settles it on Casper. It pays the network fee and never holds the money.",
    },
    casper: {
      note: "Each payment settles on Casper in seconds, on a public ledger anyone can check.",
    },
  },
  /** The four rings of the bridge node and the rows of its readout, in the order the bridge checks them. */
  limits: {
    payTo: "Who it pays",
    asset: "Which token",
    perCall: "Per call",
    perSession: "Per session",
  },
  /** The "Who it pays" row's value once the bridge has checked it: the seller's account is on your list. */
  listed: "on your list",
  /** What a readout row's mark means, for screen readers (the mark itself is ✓, ✗ or a dash). */
  check: {
    waiting: "not checked yet",
    pass: "passed",
    fail: "refused",
    skip: "not checked",
  },
  /** The line under the canvas when a run ends. */
  outcome: {
    paid: "Paid. The seller answers, and the payment settles on Casper.",
    refused: "Refused at your per-call limit. Nothing was signed.",
  },
};

export type FlowDictionary = typeof flow;
