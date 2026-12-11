/**
 * What /sell and /tr/sell show, resolved from the dictionaries of one language: the page file
 * (app/[lang]/sell/page.tsx) hands each section its slice of this view, and lib/sell/page.test.ts checks it.
 * Values from code (approved lines, counts) are filled into the dictionary's {placeholders} here; <em> and <link>
 * parts are left for the components.
 */
import type { Lang } from "../i18n/config";
import { getDictionary } from "../i18n/dictionaries";
import { format } from "../i18n/format";
import { APPLY_ID, DIY_ID, EXAMPLE_PRICES, FAQ_ID, HOW_ID, PARTNER_SEATS } from "./content";
import { PARTNER_CONTACT } from "../site/constants";

/** The order of the questions; each key is also the accordion item's value. At most five (owner instruction). */
export const SELL_FAQ_IDS = ["code", "payWith", "cost", "tryFirst", "continuity"] as const;
export type SellFaqId = (typeof SELL_FAQ_IDS)[number];

/** The anchor of an answer: /sell#faq-pay-with opens "How do buyers pay?". */
export function sellFaqAnchor(id: SellFaqId): string {
  return `${FAQ_ID}-${id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

export function sellPageView(lang: Lang) {
  const { common, sell } = getDictionary(lang);
  const { facts } = common;
  const items = sell.faq.items;
  const values: Partial<Record<SellFaqId, Record<string, string>>> = { cost: { fee: facts.feeLine } };

  return {
    lang,
    ids: { apply: APPLY_ID, diy: DIY_ID, how: HOW_ID, faq: FAQ_ID },
    header: sell.header,
    estimator: sell.estimator,
    steps: { t: sell.steps, prices: EXAMPLE_PRICES },
    apply: {
      t: sell.apply,
      seats: PARTNER_SEATS,
      contactHref: PARTNER_CONTACT.href,
      becomePartner: facts.becomePartner,
      replyTime: facts.replyTime,
    },
    faq: {
      title: sell.faq.title,
      items: SELL_FAQ_IDS.map((id) => ({
        id,
        anchor: sellFaqAnchor(id),
        q: items[id].q,
        a: format(items[id].a, values[id] ?? {}),
      })),
    },
    diy: sell.diy,
    wizard: sell.wizard,
    tokens: { selfHosted: facts.testToken, hosted: sell.wizard.settle.wcsprTestnet },
  };
}

export type SellPageView = ReturnType<typeof sellPageView>;
