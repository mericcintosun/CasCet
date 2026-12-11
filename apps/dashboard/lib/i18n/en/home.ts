/**
 * Home page strings in English: the source of HomeDictionary. The home page builder fills this module
 * (and lib/i18n/tr/home.ts) in; keep meta.title and meta.description. See lib/i18n/en/common.ts for the rules.
 */
export const home = {
  meta: {
    title: "CasCet · Agent payments, under control",
    description:
      "Give your AI agent a budget, not your wallet. CasCet lets agents pay for MCP tools on Casper over x402, within spending limits you set.",
  },
  heading: "Let your AI agent pay, without losing control.",
};

export type HomeDictionary = typeof home;
