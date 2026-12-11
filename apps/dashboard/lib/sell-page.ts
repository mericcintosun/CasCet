/**
 * What /sell and /tr/sell show, resolved from the dictionaries of one language: the page file
 * (app/[lang]/sell/page.tsx) renders this view, and lib/sell-page.test.ts checks it. Values from code
 * (commands, file names, paths, approved lines) are filled into the dictionary's {placeholders} here;
 * <em>, <code> and <link> parts are left for the components to render with rich().
 */
import { CLI_PACKAGE, CLI_VERSION } from "./connect-config";
import type { Lang } from "./i18n/config";
import { getDictionary } from "./i18n/dictionaries";
import { format } from "./i18n/format";
import { APPLY_ID, DIY_ID, GATEWAY_RECEIPTS_CODE_URL, PRICE_EXCERPT, WRAP_COMMAND } from "./sell-content";
import { SECURITY_POLICY_URL } from "./site";

/** The order of the FAQ (copy-deck-final.md 5.6); each key is also the accordion item's value. */
export const SELL_FAQ_IDS = ["payWith", "cost", "speed", "charged", "changes", "apiKey", "sales", "continuity", "audit"] as const;
export type SellFaqId = (typeof SELL_FAQ_IDS)[number];

/** Where an answer's <link> goes, for the answers that have one. */
export const SELL_FAQ_LINKS: Partial<Record<SellFaqId, string>> = {
  sales: GATEWAY_RECEIPTS_CODE_URL,
  audit: SECURITY_POLICY_URL,
};

/** The file the do-it-yourself form writes. */
export const CONFIG_FILE = "cascet.config.json";

export interface SellStepView {
  title: string;
  body: string;
  code: { caption: string; text: string; tone: "command" | "config"; copyLabel?: string } | null;
}

export function sellPageView(lang: Lang) {
  const { common, sell } = getDictionary(lang);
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

  const steps: SellStepView[] = [
    {
      title: sell.steps.wrap.title,
      body: sell.steps.wrap.body,
      code: { caption: sell.steps.wrap.codeCaption, text: WRAP_COMMAND, tone: "command", copyLabel: sell.steps.copyLabel },
    },
    {
      title: sell.steps.price.title,
      body: sell.steps.price.body,
      code: { caption: sell.steps.price.codeCaption, text: PRICE_EXCERPT, tone: "config" },
    },
    { title: sell.steps.paid.title, body: sell.steps.paid.body, code: null },
  ];

  return {
    lang,
    applyId: APPLY_ID,
    diyId: DIY_ID,
    statusLine: facts.statusLine,
    header: sell.header,
    steps: { ...sell.steps, items: steps },
    apply: sell.apply,
    faq: {
      eyebrow: sell.faq.eyebrow,
      title: sell.faq.title,
      items: SELL_FAQ_IDS.map((id) => ({ id, q: items[id].q, a: format(items[id].a, values[id]), href: SELL_FAQ_LINKS[id] ?? null })),
    },
    diy: { ...sell.diy, lead: format(sell.diy.lead, { file: CONFIG_FILE }) },
    wizard: sell.wizard,
    tokens: { selfHosted: facts.testToken, hosted: sell.wizard.settle.wcsprTestnet },
  };
}

export type SellPageView = ReturnType<typeof sellPageView>;
