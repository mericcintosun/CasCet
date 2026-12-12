/**
 * The Casper testnet node this site reads from (the live checks of /tools ask it for the fee payer's balance).
 * CASPER_NODE_URL may point at another casper-test node.
 */
export const NODE_URL = process.env.CASPER_NODE_URL ?? "https://node.testnet.casper.network/rpc";
