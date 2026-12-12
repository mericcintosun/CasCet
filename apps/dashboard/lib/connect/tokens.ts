import { KNOWN_CEP3009_ASSETS } from "@cascet/core";
import { CONNECT_NETWORKS, type ConnectNetwork } from "./config";
import { OFFICIAL_WCSPR, TOKEN_LABELS } from "../gateways/registry";

/**
 * The tokens /connect suggests under "Tokens" on each network. Read on the
 * server (app/connect/page.tsx) and passed to the builder, so @cascet/core and
 * its schema library stay out of the browser bundle.
 */

/** A token the "Tokens" field suggests. */
export interface TokenSuggestion {
  /** Bare, lower-case 64-hex package hash. */
  hash: string;
  /** Its name on this site (TOKEN_LABELS). */
  label: string;
  /** Shown after the name; null when there is nothing to add. */
  note: string | null;
}

/** No official Wrapped CSPR payment has settled on mainnet yet (CHAIN-2): the mainnet suggestion says so. */
export const MAINNET_TOKEN_NOTE = "pilot only, not yet proven";

/**
 * The suggestions for each network: the tokens of @cascet/core's
 * KNOWN_CEP3009_ASSETS that this site can name, which today is the official
 * Wrapped CSPR alone. Never CasCet's own tokens, on either network.
 */
export function tokenSuggestions(): Record<ConnectNetwork, TokenSuggestion[]> {
  const on = (network: ConnectNetwork): TokenSuggestion[] => {
    const id = CONNECT_NETWORKS[network].id;
    const known = Object.hasOwn(KNOWN_CEP3009_ASSETS, id) ? KNOWN_CEP3009_ASSETS[id]! : [];
    return known.flatMap((hash) =>
      hash === OFFICIAL_WCSPR[id]
        ? [
            network === "mainnet"
              ? { hash, label: TOKEN_LABELS.wcsprMainnet, note: MAINNET_TOKEN_NOTE }
              : { hash, label: TOKEN_LABELS.wcsprTestnet, note: null },
          ]
        : [],
    );
  };
  return { testnet: on("testnet"), mainnet: on("mainnet") };
}
