/** What the live checks (lib/status/check.ts) look at: the public test gateway, its network, its fee payer and the node. */
import { NODE_URL } from "../casper/constants";
import { PUBLIC_TEST_GATEWAY, type CasperNetwork, type GatewayFeePayer } from "../gateways/registry";

/** The gateway listed in the MCP Registry (registry/server.json): the origin of the registry's public test gateway. Testnet only. */
export const STATUS_GATEWAY_URL = new URL(PUBLIC_TEST_GATEWAY.mcpUrl).origin;

/** The network the status gateway is paid on: its fee payer is looked up for this network. */
export const STATUS_NETWORK: CasperNetwork = PUBLIC_TEST_GATEWAY.network;

/**
 * Who pays the network fee of each settle of the status gateway's payments,
 * from the registry: the fee payer of CasCet's self-hosted facilitator, which
 * settles both of its tokens. The hosted CSPR.cloud facilitator does not settle
 * this gateway's payments, so its fee payer is not checked.
 */
export const STATUS_FEE_PAYER: GatewayFeePayer = PUBLIC_TEST_GATEWAY.feePayer;

/** The Casper testnet node the fee payer's balance is read from: the one the rest of the site reads testnet from. */
export const STATUS_NODE_URL = NODE_URL;
