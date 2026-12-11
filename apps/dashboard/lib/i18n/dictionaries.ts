import type { Lang } from "./config";
import { common as enCommon, type CommonDictionary } from "./en/common";
import { connect as enConnect, type ConnectDictionary } from "./en/connect";
import { flow as enFlow, type FlowDictionary } from "./en/flow";
import { glossary as enGlossary, type GlossaryDictionary } from "./en/glossary";
import { home as enHome, type HomeDictionary } from "./en/home";
import { playground as enPlayground, type PlaygroundDictionary } from "./en/playground";
import { sell as enSell, type SellDictionary } from "./en/sell";
import { tools as enTools, type ToolsDictionary } from "./en/tools";
import { common as trCommon } from "./tr/common";
import { connect as trConnect } from "./tr/connect";
import { flow as trFlow } from "./tr/flow";
import { glossary as trGlossary } from "./tr/glossary";
import { home as trHome } from "./tr/home";
import { playground as trPlayground } from "./tr/playground";
import { sell as trSell } from "./tr/sell";
import { tools as trTools } from "./tr/tools";

/**
 * Every string of the site: one module per page plus `common`. Each key is a file name in lib/i18n/en and
 * lib/i18n/tr; dictionaries.test.ts checks that every module there is registered here.
 */
export interface Dictionary {
  common: CommonDictionary;
  /** The glossary popovers (components/shared/glossary-term.tsx), fed to GlossaryProvider by the layout. */
  glossary: GlossaryDictionary;
  home: HomeDictionary;
  /** The home page's limits playground (components/pages/home/playground). */
  playground: PlaygroundDictionary;
  /** The home page's payment flow diagram (components/pages/home/flow). */
  flow: FlowDictionary;
  connect: ConnectDictionary;
  tools: ToolsDictionary;
  sell: SellDictionary;
}

const DICTIONARIES: Record<Lang, Dictionary> = {
  en: {
    common: enCommon,
    glossary: enGlossary,
    home: enHome,
    playground: enPlayground,
    flow: enFlow,
    connect: enConnect,
    tools: enTools,
    sell: enSell,
  },
  tr: {
    common: trCommon,
    glossary: trGlossary,
    home: trHome,
    playground: trPlayground,
    flow: trFlow,
    connect: trConnect,
    tools: trTools,
    sell: trSell,
  },
};

/**
 * Server components only: read the strings of `lang` and hand client components the slice they render
 * (client-imports.test.ts keeps "use client" files from importing this module or a dictionary file).
 */
export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang];
}
