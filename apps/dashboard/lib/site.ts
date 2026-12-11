/**
 * Site-wide constants: the origin, the routes, the navigation and the links
 * that several pages share. Pages read them from here instead of hard-coding
 * them, so one edit changes the whole site. Plain data with no imports, so
 * server and client components can both use this module.
 */

/** Public origin of the site, for metadata, robots.txt and the sitemap. */
export const SITE_URL = "https://cascet.vercel.app";

/** Every page, for the sitemap. */
export const SITE_ROUTES = ["/", "/build", "/connect", "/dashboard", "/explorer", "/playground", "/status", "/withdraw"] as const;

/** Approved tagline (2026-12-03): under the logo in the footer and in the default page title. */
export const TAGLINE = "Agent payments, under control";

/** A link with its visible text. */
export interface TextLink {
  text: string;
  href: string;
}

/** G6-2 official links (the source repository): default = recommendation, confirm before merge. */
export const GITHUB_URL = "https://github.com/mericcintosun/CasCet";
/** REPO-8 docs index by audience (docs/README.md, created by another PR): default = recommendation, confirm before merge. */
export const DOCS_URL = "https://github.com/mericcintosun/CasCet/blob/main/docs/README.md";
/** G6-2 official links (the CLI package page): default = recommendation, confirm before merge. */
export const NPM_CLI_URL = "https://www.npmjs.com/package/@cascet/cli";
/** G6-1/G6-3 the one official X account: default = recommendation, confirm before merge. */
export const X_URL = "https://x.com/cascet_xyz";

/** Files and pages in the repository, derived from GITHUB_URL. */
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
export const GITHUB_RELEASES_URL = `${GITHUB_URL}/releases`;
export const SECURITY_POLICY_URL = `${GITHUB_URL}/blob/main/SECURITY.md`;
export const X402_MCP_SPEC_URL = `${GITHUB_URL}/blob/main/docs/x402-mcp-spec.md`;
export const ONCHAIN_DOC_URL = `${GITHUB_URL}/blob/main/docs/onchain.md`;

/**
 * D4 partner contact channel and reply time: default = recommendation, confirm before merge.
 * A placeholder until the owner picks an email alias or a booking link; render the link with
 * SmartLink (components/links.tsx) so a mailto: or /path value works without a page edit.
 */
export const PARTNER_CONTACT = {
  label: "Become a design partner",
  href: "https://x.com/cascet_xyz",
  replyTime: "We reply within two business days.",
} as const;

/** D6 credential (cohort), null to hide it everywhere: default = recommendation, confirm before merge. */
export const COHORT: TextLink | null = { text: "Casper Forward · Cohort 1", href: "https://forward.casper.network/teams" };
/** D6 credential (buildathon result, DoraHacks winners page, no prize amount), null to hide it: default = recommendation, confirm before merge. */
export const BUILDATHON: TextLink | null = {
  text: "2nd place, Casper Agentic Buildathon 2026",
  href: "https://dorahacks.io/hackathon/casper-agentic-buildathon-finals/winner",
};

/** Where every "Set your agent's limits" button goes: /connect with the public test gateway filled in (lib/gateways.ts). */
export const SET_LIMITS_HREF = "/connect?preset=public-test";
/** The label of that button; the header shows SET_LIMITS_SHORT_LABEL below 400 px. */
export const SET_LIMITS_LABEL = "Set your agent's limits";
export const SET_LIMITS_SHORT_LABEL = "Set limits";

export interface NavItem {
  label: string;
  href: string;
  /** Another site: opens in a new tab and shows an external-link icon. */
  external?: boolean;
}

/** The header navigation, in order. The mobile menu shows the same items. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Paid tools", href: "/tools" },
  { label: "Sell your tools", href: "/sell" },
  { label: "Docs", href: DOCS_URL, external: true },
];
