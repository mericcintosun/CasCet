/**
 * Site-wide constants: the origin, the routes, the navigation, the shared links
 * and the wording that waits for an owner decision. Pages read them from here
 * instead of hard-coding them, so one edit changes the whole site. Plain data
 * with no imports, so server and client components can both use this module.
 *
 * Decision ids (D4, CHAIN-2, ...) refer to the maintainer's internal review of
 * 2026-12-11, which is kept outside the repository. The owner confirmed every
 * one of them on 2026-12-11.
 */

// ── Origin and routes ────────────────────────────────────────────────────

/** Public origin of the site, for metadata, robots.txt and the sitemap. */
export const SITE_URL = "https://cascet.vercel.app";

/** Every page, for the sitemap. Retired routes answer 308 (next.config.mjs) and are not listed. */
export const SITE_ROUTES = ["/", "/connect", "/tools", "/sell"] as const;
export type SiteRoute = (typeof SITE_ROUTES)[number];

// ── Approved positioning (2026-12-03) ────────────────────────────────────

/** The homepage H1. */
export const HEADLINE = "Let your AI agent pay, without losing control.";
/** Under the logo in the footer, and in the default page title. */
export const TAGLINE = "Agent payments, under control";
/** The closing band of the homepage. */
export const CLOSING_LINE = "Give your agent a budget, not your wallet.";

// ── Links ────────────────────────────────────────────────────────────────

/** A link with its visible text. */
export interface TextLink {
  text: string;
  href: string;
}

/** G6-2 official links (the source repository): owner decision 2026-12-11. */
export const GITHUB_URL = "https://github.com/mericcintosun/CasCet";
/** REPO-8 docs index by audience (docs/README.md, created by another PR): owner decision 2026-12-11. */
export const DOCS_URL = "https://github.com/mericcintosun/CasCet/blob/main/docs/README.md";
/** G6-2 official links (the CLI package page): owner decision 2026-12-11. */
export const NPM_CLI_URL = "https://www.npmjs.com/package/@cascet/cli";
/** G6-1/G6-3 the one official X account: owner decision 2026-12-11. */
export const X_URL = "https://x.com/cascet_xyz";
/** The handle of X_URL ("@cascet_xyz"), for twitter:site and the footer. */
export const X_HANDLE = `@${new URL(X_URL).pathname.split("/").filter(Boolean)[0]}`;

/** Files and pages in the repository, derived from GITHUB_URL. */
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
/**
 * The GitHub release page of one version's tag ("0.1.1" → …/releases/tag/v0.1.1).
 * It shows the tag until the release notes are published, then the notes. The
 * releases list itself stays empty until the first release is published.
 */
export function githubReleaseUrl(version: string): string {
  return `${GITHUB_URL}/releases/tag/v${encodeURIComponent(version)}`;
}
export const SECURITY_POLICY_URL = `${GITHUB_URL}/blob/main/SECURITY.md`;
export const X402_MCP_SPEC_URL = `${GITHUB_URL}/blob/main/docs/x402-mcp-spec.md`;
export const ONCHAIN_DOC_URL = `${GITHUB_URL}/blob/main/docs/onchain.md`;

// ── Owner decisions (2026-12-11) ─────────────────────────────────────────
// Always use these constants; never copy their text into a page.

// X for now; an email address comes later. Render the link with
// SmartLink (components/links.tsx), so a mailto: or /path value works without a page edit.
/** D4 partner contact channel and reply time: owner decision 2026-12-11. */
export const PARTNER_CONTACT = {
  label: "Become a design partner",
  href: "https://x.com/cascet_xyz",
  replyTime: "We reply within two business days.",
} as const;

/** D5 test-token channel (an issue form; the maintainer sends a small amount by hand): owner decision 2026-12-11. */
export const TEST_TOKENS_URL = "https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml";
/** D5 the text of every TEST_TOKENS_URL button: a request, not an instant faucet. Changes with the channel. */
export const TEST_TOKENS_LABEL = "Request test tokens";
/** D5 the line beside every TEST_TOKENS_URL button. Changes with the channel. */
export const TEST_TOKENS_NOTE = "A maintainer sends a small amount of test tokens by hand.";

/** D6 credential (cohort), null to hide it everywhere: owner decision 2026-12-11. */
export const COHORT: TextLink | null = { text: "Casper Forward · Cohort 1", href: "https://forward.casper.network/teams" };
/** D6 credential (buildathon result, DoraHacks winners page, no prize amount), null to hide it: owner decision 2026-12-11. */
export const BUILDATHON: TextLink | null = {
  text: "2nd place, Casper Agentic Buildathon 2026",
  href: "https://dorahacks.io/hackathon/casper-agentic-buildathon-finals/winner",
};

/** D7 the only public wording on fees: no permanent "free" or "no fee" promise, and nothing about a take-rate: owner decision 2026-12-11. */
export const FEE_LINE = "No fees during the pilot: payments go straight from the buyer to the seller.";

/** D7 offer wording: how many design partners the site names: owner decision 2026-12-11. */
export const PARTNER_COUNT_TEXT = "three";

/** CHAIN-2 mainnet wording until the first official Wrapped CSPR payment on mainnet is recorded in docs/onchain.md: owner decision 2026-12-11. */
export const MAINNET_PLANNED_TEXT = "Mainnet planned for January 2027";
/** CHAIN-2 the one status line (hero pill, /sell, README): owner decision 2026-12-11. */
export const STATUS_LINE = `Live on Casper testnet · ${MAINNET_PLANNED_TEXT}`;

/** The approved audit wording: internal reviews only (SECURITY.md); never "audited" or an audit plan. */
export const AUDIT_LINE = "Internal security reviews, not externally audited";

/** RESEARCH-2 approved csprUSD wording: no attribution, no quarter, no support promise. */
export const CSPRUSD_LINE = "csprUSD is still in development, with no confirmed mainnet launch date or timeline.";

/**
 * Words the site must never show (positioning rules of 2026-12-11), matched
 * case-insensitively; "8dd4f1aa" is CasCet's own mainnet token package, which
 * must never be suggested. lib/site.test.ts checks every constant of this
 * module and of lib/gateways.ts against the list; page tests can reuse it.
 */
export const BANNED_PHRASES = [
  "Stripe for MCP",
  "stripe-for-mcp",
  "Payments that cascade",
  "first on Casper",
  "live on Casper mainnet",
  "live on mainnet",
  "real funds",
  "Not a demo",
  "full security review",
  "Mainnet opens",
  "8dd4f1aa",
  "takes no fee",
  "take-rate",
  "take rate",
  "Discord",
  "externally audited by",
  "audit planned",
  "five minutes",
] as const;

/**
 * The Turkish counterpart of BANNED_PHRASES, for the Turkish dictionaries (matched
 * case-insensitively with toLocaleLowerCase("tr")). Product names and the 8dd4f1aa
 * hash are covered by BANNED_PHRASES, which Turkish text is checked against too.
 */
export const BANNED_PHRASES_TR = [
  "mainnet'te canlı",
  "mainnet'te yayında",
  "demo değil",
  "gerçek fon",
  "Casper'da ilk",
  "komisyon",
  "ücretsiz",
  "denetlendi",
  "denetimden geçti",
  "beş dakika",
  "5 dakika",
] as const;

// ── Navigation ───────────────────────────────────────────────────────────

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
