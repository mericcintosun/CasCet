"use client";

import * as React from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";

/**
 * Error boundary of every page. It sits inside app/[lang]/layout.tsx, so it reads the language from the
 * provider, and renders a <section> (the layout owns <main id="main">).
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { lang, ui } = useI18n();
  const t = ui.error;
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section aria-labelledby="error-title" className="mx-auto max-w-3xl px-6 py-24 text-center sm:py-32">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">500</p>
      <h1 id="error-title" className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
        {t.title}
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-pretty leading-relaxed text-muted-foreground">{t.body}</p>
      <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
        <Button type="button" size="lg" className="gap-2" onClick={() => reset()}>
          <RotateCcw aria-hidden className="h-4 w-4" />
          {t.retry}
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={localizedHref(lang, "/")}>{t.home}</Link>
        </Button>
      </div>
      {error.digest && (
        <p className="mt-8 font-mono text-xs text-muted-foreground">{format(t.digest, { digest: error.digest })}</p>
      )}
    </section>
  );
}
