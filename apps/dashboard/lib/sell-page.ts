/**
 * What /sell and /tr/sell show, resolved from the dictionaries of one language and the public test gateway's live
 * prices: the page file (app/[lang]/sell/page.tsx) hands each section its slice of this view, and
 * lib/sell-page.test.ts checks it. Values from code (commands, file names, paths, rates, approved lines) are filled
 * into the dictionary's {placeholders} here; <em>, <code>, <link> and <term> parts are left for the components.
 */
import { usdPriceToTokenUnits } from "@cascet/core";
import { CLI_PACKAGE, CLI_VERSION, rawToTokens } from "./connect-config";
import type { GatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { tokenName } from "./home-prices";
import type { Lang } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { format } from "./i18n/format";
import {
  APPLY_ID,
  DIY_ID,
  EXAMPLE_PRICE_USD,
  EXAMPLE_TOOLS,
  FAQ_ID,
  GATEWAY_RECEIPTS_CODE_URL,
  HOW_ID,
  PARTNER_SEATS,
  PRICE_EXCERPT,
  SETTLE_TIMES,
  WRAP_COMMAND,
  WRAP_OUTPUT,
} from "./sell-content";
import { livePriceStops } from "./sell-estimator";
import { SETUP_TOKENS, liveRateFor, liveRatesOf, readTokensPerUsd } from "./sell-setup";
import { PARTNER_CONTACT, SECURITY_POLICY_URL } from "./site";

/** The order of the FAQ (copy-deck-final.md 5.6); each key is also the accordion item's value. */
export const SELL_FAQ_IDS = ["payWith", "cost", "speed", "charged", "changes", "apiKey", "sales", "continuity", "audit"] as const;
export type SellFaqId = (typeof SELL_FAQ_IDS)[number];

/** Where an answer's <link> goes, for the answers that have one. */
export const SELL_FAQ_LINKS: Partial<Record<SellFaqId, string>> = {
  sales: GATEWAY_RECEIPTS_CODE_URL,
  audit: SECURITY_POLICY_URL,
};

/** The anchor of an answer: /sell#faq-pay-with opens "What do buyers pay with?". */
export function sellFaqAnchor(id: SellFaqId): string {
  return `${FAQ_ID}-${id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** The file the do-it-yourself form writes. */
export const CONFIG_FILE = "cascet.config.json";

/**
 * The rate the Price step converts with when the public test gateway's prices cannot be read: the rate those
 * prices had on 2026-12-11 (585 test Wrapped CSPR per dollar), shown as an example, never as the live rate.
 */
export const EXAMPLE_TOKENS_PER_USD = "585";

/** The Price step's priced row: the example tool's dollar price as a token amount. */
export interface PriceConversion {
  /** The example tool's price per call in US dollars (0.02), for the page to write in its own language. */
  usd: number;
  /** The token amount, exact: 11.7 at 585 tokens per dollar. */
  amount: number;
  /** Its fraction digits (11.7 → 1), so the page writes it exactly in either language. */
  amountDigits: number;
  /** Whole tokens per dollar. */
  rate: number;
  rateDigits: number;
  /** "test WCSPR" for the live rate, null for the example rate (any token). */
  token: string | null;
  /** True when the rate is the public test gateway's, read from its live prices. */
  live: boolean;
}

const digitsOf = (decimal: string) => decimal.split(".")[1]?.length ?? 0;

/** The example tool's price converted at the public test gateway's live Wrapped CSPR rate, or at the example rate. */
export function priceConversion(prices: GatewayPrices | null): PriceConversion {
  const token = SETUP_TOKENS.hosted;
  const liveRate = liveRateFor(liveRatesOf(prices), token.packageHash);
  const live = liveRate !== null && readTokensPerUsd(liveRate) !== null;
  const rate = live ? liveRate : EXAMPLE_TOKENS_PER_USD;
  const decimals = Number(token.decimals);
  const amount = rawToTokens(usdPriceToTokenUnits(`$${EXAMPLE_PRICE_USD}`, { decimals, tokensPerUsd: Number(rate) }), decimals);
  return {
    usd: Number(EXAMPLE_PRICE_USD),
    amount: Number(amount),
    amountDigits: digitsOf(amount),
    rate: Number(rate),
    rateDigits: digitsOf(rate),
    token: live ? tokenName(PUBLIC_TEST_GATEWAY, token.packageHash.replace(/^hash-/, "")) : null,
    live,
  };
}

export function sellPageView(lang: Lang, prices: GatewayPrices | null = null) {
  const { common, glossary, sell } = getDictionary(lang);
  const { facts } = common;
  const items = sell.faq.items;

  const values: Record<SellFaqId, Record<string, string>> = {
    payWith: { csprUsd: facts.csprUsdLine },
    cost: { fee: facts.feeLine },
    speed: {},
    charged: { flag: "settleBeforeExecute" },
    changes: {},
    apiKey: { envKey: "upstream.env" },
    sales: { cli: `${CLI_PACKAGE} ${CLI_VERSION}`, path: "/receipts" },
    continuity: {},
    audit: { security: facts.securityLine },
  };

  return {
    lang,
    ids: { apply: APPLY_ID, diy: DIY_ID, how: HOW_ID, faq: FAQ_ID },
    header: sell.header,
    estimator: {
      t: sell.estimator,
      /** The public test gateway's dollar prices, as quick picks; null when they could not be read. */
      livePrices: livePriceStops(prices),
      feeLine: facts.feeLine,
    },
    steps: {
      t: sell.steps,
      wrap: { command: WRAP_COMMAND, output: WRAP_OUTPUT },
      price: { excerpt: PRICE_EXCERPT, tools: EXAMPLE_TOOLS, conversion: priceConversion(prices) },
      paid: { settle: SETTLE_TIMES },
    },
    apply: {
      t: sell.apply,
      seats: PARTNER_SEATS,
      contactHref: PARTNER_CONTACT.href,
      becomePartner: facts.becomePartner,
      replyTime: facts.replyTime,
      feeLine: facts.feeLine,
    },
    faq: {
      title: sell.faq.title,
      glossaryTitle: glossary.ui.title,
      items: SELL_FAQ_IDS.map((id) => ({
        id,
        anchor: sellFaqAnchor(id),
        q: items[id].q,
        a: format(items[id].a, values[id]),
        href: SELL_FAQ_LINKS[id] ?? null,
      })),
    },
    diy: { ...sell.diy, lead: format(sell.diy.lead, { file: CONFIG_FILE }), file: CONFIG_FILE },
    wizard: sell.wizard,
    tokens: { selfHosted: facts.testToken, hosted: sell.wizard.settle.wcsprTestnet },
  };
}

export type SellPageView = ReturnType<typeof sellPageView>;
