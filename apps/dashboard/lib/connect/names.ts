/** The tokens and sellers this site can name: the official Wrapped CSPR and what lib/gateways/registry.ts lists. */
import { GATEWAYS, OFFICIAL_WCSPR, TOKEN_LABELS, type CasperNetwork } from "../gateways/registry";

/** A token this site can name. */
export interface KnownToken {
  /** Bare, lower-case 64-hex package hash. */
  hash: string;
  /** Its name on this site (TOKEN_LABELS). */
  label: string;
  symbol: string;
  network: CasperNetwork;
  /** "official": Wrapped CSPR. "cascet-test": CasCet's own test token, which has no value. */
  issuer: "official" | "cascet-test";
}

/**
 * The site's name for a token package (bare or "hash-…"): the official Wrapped
 * CSPR of either network, or a token a listed gateway accepts. Null for any
 * other token, which the page shows by its hash only.
 */
export function knownToken(hash: string): KnownToken | null {
  const h = hash.trim().toLowerCase().replace(/^hash-/, "");
  for (const network of Object.keys(OFFICIAL_WCSPR) as CasperNetwork[]) {
    if (OFFICIAL_WCSPR[network] !== h) continue;
    const label = network === "casper:casper" ? TOKEN_LABELS.wcsprMainnet : TOKEN_LABELS.wcsprTestnet;
    return { hash: h, label, symbol: "WCSPR", network, issuer: "official" };
  }
  for (const g of GATEWAYS) {
    const a = g.assets.find((x) => x.hash === h);
    if (a) return { hash: h, label: a.label, symbol: a.symbol, network: g.network, issuer: a.issuer };
  }
  return null;
}

/** The name of the listed gateway a seller account ("00" + 64 hex) belongs to, or null. */
export function listedSellerName(payTo: string): string | null {
  const p = payTo.trim().toLowerCase();
  return GATEWAYS.find((g) => g.payTo === p)?.name ?? null;
}
