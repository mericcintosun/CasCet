/**
 * Strings of the home page's payment flow diagram (components/pages/home/flow, section #how-it-works) in English:
 * the source of FlowDictionary. The section's title and the three step captions come from home.how (homeView);
 * the refusal line under the canvas is program output (refusalOutput in lib/home-view.ts) and stays English.
 * The Casper rail is labelled "Casper" by the component (a name, the same in every language); the replay button
 * reads common.ui.replay (useI18n()).
 */
export const flow = {
  /** Accessible name of the diagram. */
  label: "How a paid tool call travels",
  controls: {
    /** Accessible name of the paid/refused toggle. */
    label: "Show a call",
    paid: "Paid call",
    refused: "Refused call",
  },
  /** The nodes, left to right. `note` is the one sentence of the node's popover. */
  nodes: {
    agent: {
      label: "Your agent",
      note: "Claude Code, Cursor or any MCP client. It calls a tool and gets a price back.",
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
    casper: {
      note: "Each payment settles on Casper in seconds. The facilitator pays the network fee.",
    },
  },
  /** The four rings of the bridge node. */
  limits: {
    payTo: "Who it pays",
    asset: "Which token",
    perCall: "Per call",
    perSession: "Per session",
  },
  /** The line under the canvas when a run ends. */
  outcome: {
    paid: "Paid. The seller answers, and the payment settles on Casper.",
    refused: "Refused at your per-call limit. Nothing was signed.",
  },
};

export type FlowDictionary = typeof flow;
