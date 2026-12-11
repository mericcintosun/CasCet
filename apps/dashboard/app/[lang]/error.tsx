"use client";

import * as React from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { StatusScreen } from "@/components/site/status-screen";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";

/**
 * Error boundary of every page. It sits inside app/[lang]/layout.tsx, so it reads the language from the
 * provider, and renders the same status screen as the 404 page (a <section>: the layout owns <main id="main">).
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { lang, ui } = useI18n();
  const t = ui.error;
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      code="500"
      title={t.title}
      body={t.body}
      actions={
        <>
          <Button type="button" size="lg" className="group gap-2" onClick={() => reset()}>
            <RotateCcw aria-hidden className="h-4 w-4 transition-transform duration-base ease-out-expo motion-safe:group-hover:-rotate-90" />
            {t.retry}
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={localizedHref(lang, "/")}>{t.home}</Link>
          </Button>
        </>
      }
      footnote={error.digest ? <p className="mt-4 font-mono text-label text-muted-foreground">{format(t.digest, { digest: error.digest })}</p> : undefined}
    />
  );
}
