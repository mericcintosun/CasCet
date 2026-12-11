"use client";

import * as React from "react";
import Link from "next/link";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { localizedHref } from "@/lib/i18n/paths";
import { ForwardArrow } from "./link-arrows";
import { StatusScreen } from "./status-screen";

/** The HTTP answer of every unknown address (middleware.ts serves the 404 page with this status). Program text. */
const NOT_FOUND_STATUS = "HTTP/1.1 404 Not Found";

/**
 * The 404 view (page-not-found/page.tsx and not-found.tsx). It renders inside app/[lang]/layout.tsx, so the provider
 * knows the language. The image's trace shows the request that found nothing: the address is read after mount
 * (the prerendered HTML is the language's /page-not-found), so the server HTML and the first render agree.
 */
export function NotFoundView() {
  const { lang, ui } = useI18n();
  const t = ui.notFound;
  const [request, setRequest] = React.useState<string | null>(null);
  React.useEffect(() => {
    const path = window.location.pathname;
    let shown = path;
    try {
      shown = decodeURI(path);
    } catch {
      // A malformed escape: show the address as typed.
    }
    setRequest(`GET ${shown}`);
  }, []);

  return (
    <StatusScreen
      code="404"
      title={t.title}
      body={t.body}
      trace={request ? [request, NOT_FOUND_STATUS] : [NOT_FOUND_STATUS]}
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
