/**
 * Everything the homepage ("/" and "/tr") shows, in one language: the dictionary strings with their
 * {placeholders} filled from lib (prices, limits, the shared fact lines), the live price rows, and the
 * program output of the refusal card. Pure, so lib/home-view.test.ts checks both languages without a
 * browser; app/[lang]/page.tsx and components/pages/home/* only render what this returns.
 */
import { DEFAULT_MAX_AUTHORIZATION_SECONDS } from "@cascet/core";
import type { Lang } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { format } from "./i18n/format";
import type { GatewayPrices } from "./gateway-prices";
import { PUBLIC_TEST_GATEWAY, TOKEN_LABELS } from "./gateways";
import { formatUtcDateTime } from "./format-date";
import { EXAMPLE_LIMITS, EXAMPLE_TOOL, EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW, PRESET_PER_CALL } from "./home-content";
import { homePriceRows } from "./home-prices";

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

/** The public block explorer of Casper testnet (the "Try it" step 3 link). */
export const TESTNET_EXPLORER_URL = "https://testnet.cspr.live";

/** The /tools anchor of the public test gateway's card (the status tag and the price card link there). */
export const PUBLIC_TEST_GATEWAY_HREF = `/tools#${PUBLIC_TEST_GATEWAY.id}`;

/** How many minutes a payment authorization may stay valid before the bridge refuses it (15). */
export const MAX_AUTHORIZATION_MINUTES = DEFAULT_MAX_AUTHORIZATION_SECONDS / 60;

/** "5.85" → "5,85" in Turkish (decimal comma); English keeps the point. Only touches a point between digits. */
export function localNumber(lang: Lang, text: string): string {
  return lang === "tr" ? text.replace(/(\d)\.(\d)/g, "$1,$2") : text;
}

/** "1000000000" raw units with 9 decimals → "1" (whole tokens), for the refusal card comment. */
function wholeTokens(raw: string, decimals = 9): string {
  const n = BigInt(raw);
  const unit = 10n ** BigInt(decimals);
  const whole = n / unit;
  const frac = (n % unit).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/**
 * The refusal card's program lines: the /connect preset's limits as the bridge reads them, the example tool's
 * 402, and the bridge's own refusal (packages/client/src/policy.ts). Program output stays English, byte for
 * byte, in both languages; only the card's title and its "#" comments are translated.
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
    // Wrapped after "exceeds" so no line passes 36 characters on a phone (design-kit.md 5.6).
    refusedDetail: ` price ${EXAMPLE_TOOL_PRICE_RAW} exceeds\n  the per-call budget ${perCall}`,
    ok: "✓ nothing was signed",
  };
}

export interface HomePriceView {
  toolId: string;
  /** The main figure ("$0.01"), the token amount when there is no dollar price, or the "not offered" text. */
  main: string;
  /** The token amount under the dollar price, when both are known. */
  sub: string | null;
  /** False when the gateway does not list the tool right now (the row is muted). */
  listed: boolean;
}

/** The homepage in `lang`. `prices` is the public test gateway's live prices, or null when they could not be read. */
export function homeView(lang: Lang, prices: GatewayPrices | null) {
  const d = getDictionary(lang);
  const t = d.home;
  const facts = d.common.facts;
  const n = (s: string) => localNumber(lang, s);
  const tokenLabel = (s: string) => s.replace(TOKEN_LABELS.cx402, facts.testToken);

  const rows = homePriceRows(PUBLIC_TEST_GATEWAY, prices);
  const priceRows: HomePriceView[] | null =
    rows &&
    rows.map((row) => {
      if (!row.listed) return { toolId: row.toolId, main: t.try.card.notListed, sub: null, listed: false };
      const amount = row.amount && n(tokenLabel(row.amount));
      const usd = row.usd && n(row.usd);
      return { toolId: row.toolId, main: usd ?? amount ?? t.try.card.noPrice, sub: usd && amount ? amount : null, listed: true };
    });
  const asOfText = prices ? formatUtcDateTime(prices.asOf, lang) : null;

  return {
    lang,
    hero: {
      status: facts.statusLine,
      title: t.heading,
      lead: t.hero.lead,
      setLimits: d.common.cta.setLimits,
      sell: t.hero.sell,
      note: t.hero.note,
      statusSr: t.hero.statusSr,
      credentialsSr: t.hero.credentialsSr,
      cohort: facts.cohort,
      buildathon: facts.buildathon,
    },
    intro: t.intro,
    how: {
      eyebrow: t.how.eyebrow,
      title: t.how.title,
      railLabel: t.how.railLabel,
      steps: [
        { tag: t.how.tagYou, ...t.how.steps.limits },
        { tag: t.how.tagAgent, ...t.how.steps.ask },
        // The third step's tag is the product name, the same in every language.
        { tag: "CasCet", ...t.how.steps.check },
      ],
    },
    limits: {
      eyebrow: t.limits.eyebrow,
      title: t.limits.title,
      lead: t.limits.lead,
      items: [
        { env: "CASCET_ALLOWED_PAYTO", ...t.limits.items.payTo },
        { env: "CASCET_ALLOWED_ASSETS", ...t.limits.items.assets },
        { env: "CASCET_MAX_PER_CALL", ...t.limits.items.perCall },
        { env: "CASCET_MAX_SESSION", ...t.limits.items.perSession },
      ],
      refusal: {
        title: t.limits.refusal.title,
        commentRules: format(t.limits.refusal.commentRules, {
          raw: PRESET_LIMITS_RAW.perCall,
          whole: n(wholeTokens(PRESET_LIMITS_RAW.perCall)),
        }),
        commentAsk: format(t.limits.refusal.commentAsk, { tool: EXAMPLE_TOOL.id, price: n(EXAMPLE_TOOL.price) }),
        output: refusalOutput(),
        footnote: format(t.limits.refusal.footnote, { cx402: facts.testToken }),
      },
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
      eyebrow: t.try.eyebrow,
      title: t.try.title,
      lead: t.try.lead,
      stepsLabel: t.try.stepsLabel,
      steps: [
        t.try.steps.key,
        t.try.steps.add,
        {
          title: t.try.steps.ask.title,
          body: format(t.try.steps.ask.body, {
            price: n(EXAMPLE_TOOL.price),
            limit: n(PRESET_PER_CALL),
            enough: n(EXAMPLE_LIMITS.perCall),
          }),
        },
      ],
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
      },
    },
    sellers: {
      eyebrow: t.sellers.eyebrow,
      title: t.sellers.title,
      lead: t.sellers.lead,
      feats: [t.sellers.feats.wrap, t.sellers.feats.price, t.sellers.feats.paid],
      offer: {
        title: t.sellers.offer.title,
        body: t.sellers.offer.body,
        fee: facts.feeLine,
        partner: facts.becomePartner,
        howSelling: t.sellers.offer.howSelling,
        replyTime: facts.replyTime,
      },
    },
    faq: {
      eyebrow: t.faq.eyebrow,
      title: t.faq.title,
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
      newTab: d.common.ui.newTab,
    },
  };
}

export type HomeView = ReturnType<typeof homeView>;
