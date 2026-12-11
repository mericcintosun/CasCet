import { Fragment } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { I18nProvider } from "@/components/i18n/i18n-provider";
import { MotionProvider } from "@/components/motion/motion-provider";
import { GlossaryProvider } from "@/components/shared/glossary-term";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { ThemeProvider } from "@/components/site/theme-provider";
import { LANGS, isLang, readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { rootMetadata } from "@/lib/i18n/metadata";
import "../globals.css";

/**
 * The root layout of every page, once per language: <html lang>, the Geist fonts, the dark-first theme (the
 * toggle stays), the skip link, the header, the one <main id="main"> and the footer. English is served at
 * unprefixed URLs through middleware.ts; Turkish lives under /tr. There is no app/layout.tsx.
 * MotionProvider (motion's LazyMotion + the visitor's reduced-motion setting) and GlossaryProvider (the glossary
 * popovers' strings) wrap the whole page, header and footer included.
 */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}
// No `dynamicParams = false` here: Next ANDs it over every segment. Each page sets it instead
// (lib/i18n/routes.test.ts checks that).

// params is { lang: string } on purpose: Next 15.5's route validator checks layouts against
// LayoutProps<"/[lang]">, whose lang is a string; { lang: Lang } fails `next build` (TS2344).
type LayoutParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: LayoutParams): Promise<Metadata> {
  return rootMetadata(await readLang(params));
}

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
    { media: "(prefers-color-scheme: light)", color: "#faf9f2" },
  ],
};

export default async function LangLayout({ children, params }: LayoutParams & { children: React.ReactNode }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound(); // unreachable for pages: the middleware only lets "en" and "tr" through
  const dictionary = getDictionary(lang);
  const t = dictionary.common;
  return (
    <html lang={lang} suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          {t.ui.skipToContent}
        </a>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <I18nProvider lang={lang} ui={t.ui}>
            <MotionProvider>
              <GlossaryProvider glossary={dictionary.glossary}>
                <SiteHeader t={{ nav: t.nav, cta: t.cta, palette: t.palette }} />
                <main id="main" tabIndex={-1} className="focus:outline-none">
                  {/* The keyed Fragment is load-bearing. `children` reaches the browser as a lazy reference; when
                      it is still pending as hydration gets here, React suspends inside <main>, replays <main> and
                      meets its first child where it expects <main> itself: React error #418 and a full client
                      re-render (seen on about one load in five on a busy machine). With a keyed Fragment the
                      Fragment suspends instead, and it claims no DOM node. lib/layout-hydration.test.ts pins it. */}
                  <Fragment key="page">{children}</Fragment>
                </main>
                <SiteFooter lang={lang} t={t} />
              </GlossaryProvider>
            </MotionProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
