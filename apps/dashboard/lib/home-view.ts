/**
 * Everything the homepage ("/" and "/tr") shows, in one language: the dictionary strings with their {placeholders}
 * filled from lib (prices, limits, settle times, the shared fact lines), the live price rows, the agent session of
 * "Try it on testnet" and the numbers of the seller section. Pure, so lib/home-view.test.ts checks both languages
 * without a browser; app/[lang]/page.tsx and components/pages/home/* only render what this returns.
 */
import { DEFAULT_MAX_AUTHORIZATION_SECONDS } from "@cascet/core";
import type { Lang } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { format } from "./i18n/format";
import type { GatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY, TOKEN_LABELS } from "./gateways";
import { formatUtcDateTime } from "./format-date";
import {
  EXAMPLE_LIMITS,
  EXAMPLE_TOOL,
  EXAMPLE_TOOL_PRICE_RAW,
  PRESET_LIMITS_RAW,
  PRESET_PER_CALL,
  SELLER_EXAMPLE,
  SELLER_WRAP_COMMAND,
  SETTLE_SECONDS,
} from "./home-content";
import { homePriceRows } from "./home-prices";
import { sessionStepProgress, trySessionLines } from "./home-session";
import { centsOf, settleScale } from "./seller-pricing";

/** The anchors of the homepage. HOW_IT_WORKS_ID (components/site-nav.ts) is "how-it-works". */
export const HOME_IDS = { limits: "limits", tryIt: "try-it", sellers: "for-sellers", faq: "faq" } as const;

/** FAQ item ids, in order: docs and other pages link to them (/#faq-pay-with opens that answer). */
export const FAQ_IDS = {
  mcpX402: "faq-mcp-x402",
  spendMore: "faq-spend-more",
  agents: "faq-agents",
  payWith: "faq-pay-with",
  fee: "faq-fee",
  audit: "faq-audit",
} as const;

/** The glossary chips beside the FAQ ("Words we use"), in order. */
export const FAQ_GLOSSARY = ["x402", "mcp", "wcspr", "facilitator", "testnet"] as const;

/** The public block explorer of Casper testnet (where a paid call of the session shows up). */
export const TESTNET_EXPLORER_URL = "https://testnet.cspr.live";

/** The /tools anchor of the public test gateway's card (the price panel links there). */
export const PUBLIC_TEST_GATEWAY_HREF = `/tools#${PUBLIC_TEST_GATEWAY.id}`;

/** How many minutes a payment authorization may stay valid before the bridge refuses it (15). */
export const MAX_AUTHORIZATION_MINUTES = DEFAULT_MAX_AUTHORIZATION_SECONDS / 60;

/** "5.85" → "5,85" in Turkish (decimal comma); English keeps the point. Only touches a point between digits. */
export function localNumber(lang: Lang, text: string): string {
  return lang === "tr" ? text.replace(/(\d)\.(\d)/g, "$1,$2") : text;
}

/**
 * The bridge's refusal of the example call under the /connect preset (packages/client/src/policy.ts), as program
 * lines: English, byte for byte, in both languages. The flow diagram (#how-it-works) types it under its canvas.
 */
export function refusalOutput() {
  const perCall = PRESET_LIMITS_RAW.perCall;
  return {
    perCallEnv: "CASCET_MAX_PER_CALL=",
    perCallRaw: perCall,
    sessionEnv: "CASCET_MAX_SESSION=",
    sessionRaw: PRESET_LIMITS_RAW.perSession,
    request: "← 402 Payment Required",
    amount: `  amount: ${EXAMPLE_TOOL_PRICE_RAW}`,
    refused: "✗ payment refused:",
    // Wrapped after "exceeds" so no line passes 36 characters on a phone.
    refusedDetail: ` price ${EXAMPLE_TOOL_PRICE_RAW} exceeds\n  the per-call budget ${perCall}`,
    ok: "✓ nothing was signed",
  };
}

/** A number a NumberTicker counts to, with the fraction digits it is written with ("5.85" → 5.85, 2). */
export interface TickerValue {
  value: number;
  decimals: number;
}

/** "5.85" → { value: 5.85, decimals: 2 }. */
export function tickerValue(decimal: string): TickerValue {
  return { value: Number(decimal), decimals: decimal.split(".")[1]?.length ?? 0 };
}

/** One row of the live price panel. */
export interface TryPriceRow {
  toolId: string;
  /** One line on what the tool returns, in the page's language. */
  description: string;
  listed: boolean;
  /** US dollars per call. */
  usd: TickerValue | null;
  /** The price in the gateway's preferred token, in whole tokens, and that token's name. */
  amount: TickerValue | null;
  token: string | null;
  /** Instead of a price: "Not offered right now" or "No price right now". */
  note: string | null;
}

/** A tool the seller section's price stepper can start from. */
export interface SellerPriceTool {
  toolId: string;
  /** The tool's price in whole US cents. */
  cents: number;
  /** Tokens per US dollar at the gateway's rate ("585"), or null when it is not known. */
  perUsd: string | null;
  /** The token of that rate, as the page names it ("test WCSPR"), or null. */
  token: string | null;
  /** True when the price was read from the live gateway just now. */
  live: boolean;
}

/** When the gateway cannot be read, the stepper starts from the one-tool config example, with no rate. */
const SELLER_FALLBACK_TOOL: SellerPriceTool = {
  toolId: SELLER_EXAMPLE.toolId,
  cents: centsOf(SELLER_EXAMPLE.usd) ?? 2,
  perUsd: null,
  token: null,
  live: false,
};

/** The homepage in `lang`. `prices` is the public test gateway's live prices, or null when they could not be read. */
export function homeView(lang: Lang, prices: GatewayPrices | null) {
  const d = getDictionary(lang);
  const t = d.home;
  const facts = d.common.facts;
  const n = (s: string) => localNumber(lang, s);
  const tokenLabel = (s: string) => s.replace(TOKEN_LABELS.cx402, facts.testToken);

  const rows = homePriceRows(PUBLIC_TEST_GATEWAY, prices);
  const descriptions: Record<string, string> = t.try.card.tools;
  const priceRows: TryPriceRow[] | null =
    rows &&
    rows.map((row) => {
      const description = descriptions[row.toolId] ?? "";
      if (!row.listed) return { toolId: row.toolId, description, listed: false, usd: null, amount: null, token: null, note: t.try.card.notListed };
      const usd = row.usd === null ? null : tickerValue(row.usd);
      const amount = row.amount === null ? null : tickerValue(row.amount);
      return {
        toolId: row.toolId,
        description,
        listed: true,
        usd,
        amount,
        token: row.token && tokenLabel(row.token),
        note: usd === null && amount === null ? t.try.card.noPrice : null,
      };
    });
  const asOfText = prices ? formatUtcDateTime(prices.asOf, lang) : null;

  const liveTools: SellerPriceTool[] = (rows ?? []).flatMap((row) => {
    const cents = row.listed && row.usd !== null ? centsOf(row.usd) : null;
    return cents === null ? [] : [{ toolId: row.toolId, cents, perUsd: row.perUsd, token: row.token && tokenLabel(row.token), live: true }];
  });
  const sellerTools = liveTools.length > 0 ? liveTools : [SELLER_FALLBACK_TOOL];
  const settle = settleScale(SETTLE_SECONDS);

  const session = t.try.session;
  const sessionText = {
    keyNote: session.keyNote,
    limitNote: format(session.limitNote, { limit: n(PRESET_PER_CALL) }),
    ask: session.ask,
    refusedNote: format(session.refusedNote, { enough: n(EXAMPLE_LIMITS.perCall) }),
    paid: format(session.paid, { price: n(EXAMPLE_TOOL.price) }),
  };
  const sessionLines = trySessionLines(sessionText, lang);

  return {
    lang,
    hero: {
      title: t.heading,
      lead: t.hero.lead,
      setLimits: d.common.cta.setLimits,
      sell: t.hero.sell,
      credentialsSr: t.hero.credentialsSr,
      cohort: facts.cohort,
      buildathon: facts.buildathon,
      skip: t.hero.skip,
    },
    intro: t.intro,
    how: {
      title: t.how.title,
      lead: t.how.lead,
      steps: [
        { tag: t.how.tagYou, ...t.how.steps.limits },
        { tag: t.how.tagAgent, ...t.how.steps.ask },
        // The third step's tag is the product name, the same in every language.
        { tag: "CasCet", ...t.how.steps.check },
      ],
    },
    limits: {
      title: t.limits.title,
      lead: t.limits.lead,
      items: [
        { env: "CASCET_ALLOWED_PAYTO", ...t.limits.items.payTo },
        { env: "CASCET_ALLOWED_ASSETS", ...t.limits.items.assets },
        { env: "CASCET_MAX_PER_CALL", ...t.limits.items.perCall },
        { env: "CASCET_MAX_SESSION", ...t.limits.items.perSession },
      ],
      details: {
        trigger: t.limits.details.trigger,
        items: [
          t.limits.details.items.where,
          t.limits.details.items.start,
          t.limits.details.items.session,
          t.limits.details.items.ceiling,
          format(t.limits.details.items.builtIn, { minutes: MAX_AUTHORIZATION_MINUTES }),
          t.limits.details.items.key,
        ],
      },
    },
    try: {
      title: t.try.title,
      lead: t.try.lead,
      stepsLabel: t.try.stepsLabel,
      steps: [
        t.try.steps.key,
        t.try.steps.add,
        { title: t.try.steps.ask.title, body: format(t.try.steps.ask.body, { limit: n(PRESET_PER_CALL), enough: n(EXAMPLE_LIMITS.perCall) }) },
      ],
      session: { title: session.title, lines: sessionLines, progress: sessionLines.map((_, i) => sessionStepProgress(sessionLines, i, 3)) },
      openSetup: t.try.openSetup,
      requestTokens: facts.requestTestTokens,
      tokensNote: facts.testTokensNote,
      card: {
        title: t.try.card.title,
        subtitle: format(t.try.card.subtitle, { network: t.try.card.network }),
        rows: priceRows,
        unread: t.try.card.unread,
        seeChecks: t.try.card.seeChecks,
        asOf: prices && asOfText ? format(t.try.card.asOf, { date: asOfText }) : null,
        asOfIso: prices?.asOf ?? null,
        pricesSr: t.try.card.pricesSr,
        explorer: t.try.card.explorer,
      },
    },
    sellers: {
      title: t.sellers.title,
      lead: t.sellers.lead,
      howSelling: t.sellers.howSelling,
      wrap: { ...t.sellers.wrap, commandText: SELLER_WRAP_COMMAND, perCall: format(t.sellers.wrap.perCall, { price: n(`$${SELLER_EXAMPLE.usd}`) }) },
      price: { ...t.sellers.price, tools: sellerTools },
      paid: {
        title: t.sellers.paid.title,
        body: t.sellers.paid.body,
        stat: format(t.sellers.paid.stat, {
          min: settle.rounded.min,
          max: settle.rounded.max,
          median: settle.rounded.median,
          count: SETTLE_SECONDS.payments,
        }),
        median: t.sellers.paid.median,
        unit: t.sellers.paid.unit,
        axis: t.sellers.paid.axis,
        scale: settle,
      },
      partners: {
        ...t.sellers.partners,
        cta: facts.becomePartner,
        replyTime: facts.replyTime,
        fee: facts.feeLine,
      },
    },
    faq: {
      title: t.faq.title,
      glossaryTitle: d.glossary.ui.title,
      glossary: FAQ_GLOSSARY,
      items: (Object.keys(FAQ_IDS) as (keyof typeof FAQ_IDS)[]).map((key) => {
        const item = t.faq.items[key];
        return {
          id: FAQ_IDS[key],
          q: item.q,
          a: format(item.a, { csprUsd: facts.csprUsdLine, fee: facts.feeLine, security: facts.securityLine }),
        };
      }),
    },
    closing: {
      ...t.closing,
      setLimits: d.common.cta.setLimits,
    },
  };
}

export type HomeView = ReturnType<typeof homeView>;
