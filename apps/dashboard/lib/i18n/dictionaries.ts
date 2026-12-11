import type { Lang } from "./config";
import { common as enCommon, type CommonDictionary } from "./en/common";
import { connect as enConnect, type ConnectDictionary } from "./en/connect";
import { home as enHome, type HomeDictionary } from "./en/home";
import { sell as enSell, type SellDictionary } from "./en/sell";
import { tools as enTools, type ToolsDictionary } from "./en/tools";
import { common as trCommon } from "./tr/common";
import { connect as trConnect } from "./tr/connect";
import { home as trHome } from "./tr/home";
import { sell as trSell } from "./tr/sell";
import { tools as trTools } from "./tr/tools";

/**
 * Every string of the site: one module per page plus `common`. Each key is a file name in lib/i18n/en and
 * lib/i18n/tr; dictionaries.test.ts checks that every module there is registered here.
 */
export interface Dictionary {
  common: CommonDictionary;
  home: HomeDictionary;
  connect: ConnectDictionary;
  tools: ToolsDictionary;
  sell: SellDictionary;
}

const DICTIONARIES: Record<Lang, Dictionary> = {
  en: { common: enCommon, home: enHome, connect: enConnect, tools: enTools, sell: enSell },
  tr: { common: trCommon, home: trHome, connect: trConnect, tools: trTools, sell: trSell },
};

/**
 * Server components only: read the strings of `lang` and hand client components the slice they render
 * (client-imports.test.ts keeps "use client" files from importing this module or a dictionary file).
 */
export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang];
}
