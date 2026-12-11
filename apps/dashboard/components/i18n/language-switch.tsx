"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { useRoute } from "@/components/i18n/use-route";
import { LANGS, LANG_LABELS } from "@/lib/i18n/config";
import { languageHref } from "@/lib/i18n/language-href";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils";

/**
 * EN · TR (the header and the footer) or English · Türkçe (`full`, the mobile menu): the same page in the other
 * language, as a segmented control at the height of the header's buttons. The current language is a raised neutral
 * segment, like the theme in ThemeChoice: lime stays the signal of the main button.
 *
 * A plain <a>, not next/link: a full load gives the new <html lang>, metadata and hreflang at once.
 * The rendered href comes from useRoute(), so it is the same on the server and in the browser (on a 404 it is
 * the other language's 404). A plain click opens languageHref() instead: the exact path (also an unknown one),
 * ?query and #hash. A modified click opens the href.
 */
export function LanguageSwitch({ full = false, className }: { full?: boolean; className?: string }) {
  const { lang, ui } = useI18n();
  const { path } = useRoute();
  return (
    <div
      role="group"
      aria-label={ui.languageSwitch.label}
      className={cn("inline-flex h-9 items-center gap-0.5 rounded-lg border border-border bg-card p-1", full && "w-full", className)}
    >
      {LANGS.map((code) => {
        const label = full ? LANG_LABELS[code].name : LANG_LABELS[code].short;
        const segment = cn(
          "flex h-full items-center justify-center rounded-md px-2 font-mono text-[11px] font-medium transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          full && "flex-1 font-sans text-sm",
        );
        if (code === lang) {
          return (
            <span
              key={code}
              aria-current="true"
              lang={code}
              className={cn(segment, "bg-secondary text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))]")}
            >
              {label}
              {!full && <span className="sr-only"> ({LANG_LABELS[code].name})</span>}
            </span>
          );
        }
        const href = localizedHref(code, path);
        return (
          <a
            key={code}
            href={href}
            hrefLang={code}
            lang={code}
            className={cn(segment, "text-muted-foreground hover:bg-secondary hover:text-foreground")}
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const target = languageHref(code, window.location);
              if (target === href) return;
              event.preventDefault();
              window.location.assign(target);
            }}
          >
            {label}
            {!full && <span className="sr-only"> ({LANG_LABELS[code].name})</span>}
          </a>
        );
      })}
    </div>
  );
}
