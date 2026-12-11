"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { localizedHref } from "@/lib/i18n/paths";

/**
 * The 404 view (page-not-found/page.tsx and not-found.tsx), in the old Section look: mono lime eyebrow, one
 * h1, a muted line and the lime button. It renders inside app/[lang]/layout.tsx, so the provider knows the
 * language; it renders a <section>, never a second <main>.
 */
export function NotFoundView() {
  const { lang, ui } = useI18n();
  const t = ui.notFound;
  return (
    <section aria-labelledby="not-found-title" className="mx-auto max-w-3xl px-6 py-24 text-center sm:py-32">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">404</p>
      <h1 id="not-found-title" className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
        {t.title}
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-pretty leading-relaxed text-muted-foreground">{t.body}</p>
      <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="lg" className="gap-2">
          <Link id="not-found-home" href={localizedHref(lang, "/")}>
            {t.home}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={localizedHref(lang, "/tools")}>{t.tools}</Link>
        </Button>
      </div>
    </section>
  );
}
