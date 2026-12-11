"use client";

import * as React from "react";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";

type Ui = CommonDictionary["ui"];
const I18nContext = React.createContext<{ lang: Lang; ui: Ui } | null>(null);

/** Set once by app/[lang]/layout.tsx: the page language and the shared UI strings for client components. */
export function I18nProvider({ lang, ui, children }: { lang: Lang; ui: Ui; children: React.ReactNode }) {
  const value = React.useMemo(() => ({ lang, ui }), [lang, ui]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): { lang: Lang; ui: Ui } {
  const value = React.useContext(I18nContext);
  if (!value) throw new Error("useI18n() needs <I18nProvider> (app/[lang]/layout.tsx)");
  return value;
}
