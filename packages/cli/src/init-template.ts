import {
  DEFAULT_FACILITATOR_URL,
  DEFAULT_GATEWAY_PORT,
  DEFAULT_SELF_HOSTED_FACILITATOR_URL,
  KNOWN_CEP3009_ASSETS,
  NETWORK_CASPER_MAINNET,
  NETWORK_CASPER_TESTNET,
} from "@cascet/core";
import { CliError } from "./args.js";

/** Left in the template on purpose: `cascet wrap` refuses to start until it is replaced. */
export const PAYTO_PLACEHOLDER = "<00 + your 64-hex account hash: run cascet account-hash <your public key>>";

/**
 * Left in the mainnet template on purpose, like {@link PAYTO_PLACEHOLDER}: it is
 * not a URL origin, so `cascet wrap` refuses to start until it is replaced.
 */
export const PUBLIC_URL_PLACEHOLDER = "<the https origin buyers reach this gateway at, e.g. https://mcp.example.com>";

/**
 * The mainnet template's facilitator.apiKey: a reference to the CSPR_CLOUD_TOKEN
 * environment variable, so the CSPR.cloud access token never sits in the file.
 * The gateway README, the examples, CI and `cascet wrap`'s warning about
 * secrets written into a readable config use the same name.
 */
export const CSPR_CLOUD_TOKEN_REFERENCE = "${CSPR_CLOUD_TOKEN}";

/** A public Casper mainnet node, for the gateway's read-only on-chain checks (settlement.nodeUrl). */
export const CASPER_MAINNET_NODE_URL = "https://node.mainnet.casper.network/rpc";

/**
 * CasCet's testnet x402 token, CX402 (CasCet test token): a Cep18X402 build whose
 * transfer_with_authorization takes `amount`, which the self-hosted facilitator
 * (casper-x402 1.0.0) settles. Its EIP-712 domain name is "CasCet X402 Token".
 */
export const CASCET_TESTNET_X402_TOKEN = "hash-cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";

/**
 * The official Wrapped CSPR on Casper mainnet, as its contract reports it.
 * Read on-chain on 2026-12-11 (read-only RPC, node.mainnet.casper.network,
 * block 9872164): package 8df5d267…, active contract aeda05e7… (contract
 * version 3; versions 1 and 2 disabled), named keys name "Wrapped CSPR",
 * symbol "WCSPR", decimals 9 and chain_name "casper:casper", and a
 * transfer_with_authorization that takes `value` (cep3009-value). The contract
 * stores no EIP-712 version: its code is byte-identical to testnet Wrapped
 * CSPR's (contract version 8), whose settlements sign version "1".
 */
export const MAINNET_WCSPR = Object.freeze({
  packageHash: "hash-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
  name: "Wrapped CSPR",
  symbol: "WCSPR",
  decimals: 9,
  version: "1",
  authorization: "cep3009-value",
});

/**
 * Where the mainnet path stands, printed first in the mainnet next steps.
 * Update it when the first mainnet settlement is recorded in docs/onchain.md.
 */
export const MAINNET_STATUS = [
  "  As of 2026-12-11 no official Wrapped CSPR payment has settled on mainnet through CasCet; the first",
  "  run is planned for 2026-12-22. Start with your smallest price, and ask buyers to start with small caps.",
] as const;

/** Networks `cascet init --network` writes a template for. */
export const INIT_NETWORKS = ["testnet", "mainnet"] as const;
export type InitNetwork = (typeof INIT_NETWORKS)[number];

/** The network of `cascet init [--network mainnet|testnet]`: testnet when the flag is left out. */
export function initNetwork(flags: ReadonlyMap<string, string | undefined>): InitNetwork {
  if (!flags.has("--network")) return "testnet";
  const value = flags.get("--network");
  if (value === undefined) throw new CliError("--network needs a value: use --network mainnet or --network testnet");
  const network = INIT_NETWORKS.find(name => name === value);
  if (network === undefined) {
    throw new CliError(`--network must be "mainnet" or "testnet"; got ${JSON.stringify(value.slice(0, 40))}`);
  }
  return network;
}

/** An exact npm version ("0.1.2", "1.0.0-rc.1"), never a range or a tag. */
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * The command that runs the published CLI at exactly `version` (npx with the
 * package name and that version), so a copied command never runs another
 * release. Without a readable version (a build missing its package.json) it
 * falls back to the bare `cascet` command, never to an unpinned package.
 */
export function publishedCli(version: string): string {
  return EXACT_VERSION.test(version) ? `npx -y @cascet/cli@${version}` : "cascet";
}

/** The template's upstream and pricing, new objects on every call. */
const templateUpstream = () => ({ type: "stdio", command: "node", args: ["./my-mcp-server.js"] });
const templatePricing = () => ({ tools: { my_tool: { price: "$0.01", description: "example priced tool" } } });

/**
 * Starter cascet.config.json.
 *
 * - testnet (default): CX402 (CasCet test token), settled by CasCet's
 *   self-hosted facilitator.
 * - mainnet: the official Wrapped CSPR, settled by the hosted facilitator with
 *   the CSPR.cloud token read from CSPR_CLOUD_TOKEN, and a node for the on-chain
 *   checks. payTo and publicUrl are placeholders `cascet wrap` refuses, and
 *   there is no tokensPerUsd: the seller sets the rate.
 */
export function initTemplate(name: string, network: InitNetwork = "testnet"): Record<string, unknown> {
  if (network === "mainnet") {
    return {
      name,
      upstream: templateUpstream(),
      network: NETWORK_CASPER_MAINNET,
      payTo: PAYTO_PLACEHOLDER,
      publicUrl: PUBLIC_URL_PLACEHOLDER,
      // EIP-712 domain name and version as on-chain; no tokensPerUsd on purpose (see the next steps).
      asset: { ...MAINNET_WCSPR },
      facilitator: { url: DEFAULT_FACILITATOR_URL, apiKey: CSPR_CLOUD_TOKEN_REFERENCE, authScheme: "raw" },
      settlement: { nodeUrl: CASPER_MAINNET_NODE_URL },
      pricing: templatePricing(),
      port: DEFAULT_GATEWAY_PORT,
    };
  }
  return {
    name,
    upstream: templateUpstream(),
    network: NETWORK_CASPER_TESTNET,
    payTo: PAYTO_PLACEHOLDER,
    asset: {
      packageHash: CASCET_TESTNET_X402_TOKEN,
      // Must equal the token's EIP-712 domain name and version, or signatures will not verify.
      name: "CasCet X402 Token",
      symbol: "CX402",
      decimals: 9,
      version: "1",
      tokensPerUsd: 50,
    },
    facilitator: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL },
    pricing: templatePricing(),
    port: DEFAULT_GATEWAY_PORT,
  };
}

/**
 * What to do after `cascet init`, printed to the terminal. Every command runs
 * the published CLI at `cliVersion` ({@link publishedCli}); only the testnet
 * template's self-hosted facilitator needs a CasCet checkout.
 */
export function initNextSteps(network: InitNetwork, cliVersion: string): string {
  const cli = publishedCli(cliVersion);
  const accountHashStep = [
    "  1. payTo is your ACCOUNT HASH, not your public key. Get it with",
    `       ${cli} account-hash <your public key (01... or 02...)>`,
  ];
  if (network === "mainnet") {
    return [
      "Next steps (Casper MAINNET: buyers pay in the official Wrapped CSPR, and each payment is a mainnet transfer):",
      ...MAINNET_STATUS,
      ...accountHashStep,
      '     and paste the printed 00... value into "payTo". Payments land in that account as WCSPR.',
      '  2. Add "tokensPerUsd" to "asset": how many WCSPR make 1 USD, which is 1 / the CSPR price in',
      "     USD (1 WCSPR = 1 CSPR). At $0.0015 per CSPR it is about 667. The template leaves it out so",
      "     that the rate is yours: re-rate it when the CSPR price moves (say by 15%), then restart.",
      `  3. The hosted facilitator (${DEFAULT_FACILITATOR_URL}) settles each payment, so you`,
      "     need no fee-payer key. It needs a CSPR.cloud access token, read from the CSPR_CLOUD_TOKEN",
      `     environment variable ("${CSPR_CLOUD_TOKEN_REFERENCE}"): set it where the gateway runs, not in the file.`,
      "     settlement.nodeUrl lets the gateway check each payment on-chain before it is verified.",
      `  4. Serve the gateway over HTTPS (for example behind Caddy; it listens on 127.0.0.1:${DEFAULT_GATEWAY_PORT}) and`,
      '     set "publicUrl" to that origin, e.g. https://mcp.example.com.',
      "  5. Price your tools under pricing.tools, then start the paid gateway:",
      `       ${cli} wrap`,
      "  6. Buyers pay with",
      `       ${cli} connect <publicUrl>/mcp`,
      "     setting CASCET_NETWORK=casper:casper, CASCET_ALLOWED_PAYTO=<your payTo>,",
      `     CASCET_ALLOWED_ASSETS=${MAINNET_WCSPR.packageHash}`,
      "     and their own CASCET_MAX_PER_CALL and CASCET_MAX_SESSION limits, in raw units (1 WCSPR is",
      "     1000000000): at 667 WCSPR per USD a $0.01 call is 6670000000.",
    ].join("\n");
  }
  const wcsprTestnet = KNOWN_CEP3009_ASSETS[NETWORK_CASPER_TESTNET]?.[0] ?? "";
  const wcsprMainnet = KNOWN_CEP3009_ASSETS[NETWORK_CASPER_MAINNET]?.[0] ?? "";
  return [
    "Next steps (Casper testnet):",
    ...accountHashStep,
    '     and paste the printed 00... value into "payTo".',
    `  2. The template settles through a self-hosted facilitator at ${DEFAULT_SELF_HOSTED_FACILITATOR_URL},`,
    "     paying in CX402 (CasCet test token), whose transfer_with_authorization takes `amount`.",
    "     Start the facilitator from a CasCet checkout (https://github.com/mericcintosun/CasCet):",
    "       pnpm install && pnpm build",
    "       CASCET_FACILITATOR_KEY=/absolute/path/fee-payer.pem CASCET_SELLER_ACCOUNT_HASH=<your payTo> \\",
    "         pnpm --filter @cascet/e2e facilitator",
    "     The fee-payer key pays the CSPR gas of every settlement: fund it with testnet CSPR and keep it",
    "     separate from your payTo account.",
    `     The hosted facilitator (${DEFAULT_FACILITATOR_URL}, CSPR.cloud token in facilitator.apiKey)`,
    "     only settles CEP-3009 tokens that take `value`, such as the official Wrapped CSPR",
    `     (testnet hash-${wcsprTestnet},`,
    `      mainnet hash-${wcsprMainnet}); it cannot settle CX402.`,
    "  3. Price your tools under pricing.tools, then start the paid gateway:",
    `       ${cli} wrap`,
    "  For mainnet (official Wrapped CSPR, hosted facilitator, no checkout), run in an empty folder:",
    `       ${cli} init --network mainnet`,
  ].join("\n");
}
