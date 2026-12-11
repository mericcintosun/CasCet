/**
 * Everything the homepage ("/" and "/tr") shows, in one language, shaped for its sections: the hero, how it works,
 * the limits playground's four rows, the seller section, the FAQ and the closing band. Plain words only (owner rule
 * of 2026-12-11). Pure, so lib/home-view.test.ts checks both languages without a browser; app/[lang]/page.tsx and
 * components/pages/home/* only render what this returns.
 */
import type { Lang } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW } from "./home-content";
import { LIMIT_IDS } from "./playground/session";

/**
 * The anchors of the homepage. HOW_IT_WORKS_ID (components/site-nav.ts) is "how-it-works". "try-it" is the closing
 * band, where the visitor starts on the test network; the command palette and other pages link to all of them.
 */
export const HOME_IDS = { limits: "limits", tryIt: "try-it", sellers: "for-sellers", faq: "faq" } as const;

/** FAQ item ids, in order: a link to /#faq-pay-with opens that answer. */
export const FAQ_IDS = {
  spendMore: "faq-spend-more",
  code: "faq-code",
  agents: "faq-agents",
  payWith: "faq-pay-with",
  fee: "faq-fee",
} as const;

/**
 * The bridge's refusal of the example call under the /connect preset (packages/client/src/policy.ts), as program
 * lines, English byte for byte. The flow diagram (components/pages/home/flow) receives it.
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

/** The homepage in `lang`. */
export function homeView(lang: Lang) {
  const d = getDictionary(lang);
  const t = d.home;
  const facts = d.common.facts;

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
      /** The four limits in the order CasCet checks them. */
      items: LIMIT_IDS.map((id) => ({ id, ...t.limits.items[id] })),
    },
    sellers: {
      title: t.sellers.title,
      lead: t.sellers.lead,
      howSelling: t.sellers.howSelling,
      points: [t.sellers.points.code, t.sellers.points.price, t.sellers.points.paid],
      partners: {
        ...t.sellers.partners,
        cta: facts.becomePartner,
        replyTime: facts.replyTime,
      },
    },
    faq: {
      title: t.faq.title,
      more: t.faq.more,
      items: (Object.keys(FAQ_IDS) as (keyof typeof FAQ_IDS)[]).map((key) => ({ id: FAQ_IDS[key], ...t.faq.items[key] })),
    },
    closing: {
      ...t.closing,
      setLimits: d.common.cta.setLimits,
    },
  };
}

export type HomeView = ReturnType<typeof homeView>;
