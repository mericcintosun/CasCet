/**
 * The code values of /sell (app/[lang]/sell/page.tsx): its anchors, the example prices of the "Set prices" step and
 * the number of partner seats. The words live in lib/i18n/{en,tr}/sell.ts; lib/sell/content.test.ts checks these.
 */

// ── Anchors ──────────────────────────────────────────────────────────────

/** The design partner offer. Other pages link to /sell#apply. */
export const APPLY_ID = "apply";
/** The do-it-yourself setup: /build answers 308 to /sell#do-it-yourself (next.config.mjs). */
export const DIY_ID = "do-it-yourself";
/** The three steps (Connect, Set prices, Get paid). */
export const HOW_ID = "how-selling-works";
/** The questions; each answer also has its own anchor (sellFaqAnchor of lib/sell/page.ts). */
export const FAQ_ID = "faq";

// ── The "Set prices" step ───────────────────────────────────────────────

/** The price of the first example tool, in US dollars: also where the earnings estimator starts. */
export const EXAMPLE_PRICE_USD = "0.02";

/**
 * Three example tools as a buyer meets them: two priced per call in US dollars, one free (usd 0). The names are
 * sell.steps.price.tools of the dictionaries.
 */
export const EXAMPLE_PRICES = [
  { tool: "search", usd: Number(EXAMPLE_PRICE_USD) },
  { tool: "summary", usd: 0.05 },
  { tool: "topics", usd: 0 },
] as const;

/** How many design partners the offer names: PARTNER_COUNT_TEXT ("three") of lib/site/constants.ts, as a number. */
export const PARTNER_SEATS = 3;
