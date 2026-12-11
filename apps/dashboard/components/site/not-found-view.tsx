"use client";

import Link from "next/link";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { localizedHref } from "@/lib/i18n/paths";
import { ForwardArrow } from "./link-arrows";
import { StatusScreen } from "./status-screen";

/**
 * The 404 view (page-not-found/page.tsx and not-found.tsx). It renders inside app/[lang]/layout.tsx, so the provider
 * knows the language.
 */
export function NotFoundView() {
  const { lang, ui } = useI18n();
  const t = ui.notFound;

  return (
    <StatusScreen
      code="404"
      title={t.title}
      body={t.body}
      actions={
        <>
          <Button asChild size="lg" className="group gap-2">
            <Link id="not-found-home" href={localizedHref(lang, "/")}>
              {t.home}
              <ForwardArrow />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={localizedHref(lang, "/tools")}>{t.tools}</Link>
          </Button>
        </>
      }
    />
  );
}
