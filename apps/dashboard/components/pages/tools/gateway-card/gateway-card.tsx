import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SmartLink } from "@/components/shared/links";
import { Button } from "@/components/ui/button";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { TEST_TOKENS_URL } from "@/lib/site/constants";
import type { CheckRowView, GatewayView } from "@/lib/tools/view";
import { SetupDetails } from "./setup-details";
import { ToolList } from "./tool-list";

export interface GatewayCardProps {
  view: GatewayView;
  /** The live checks, for the gateway /api/status checks (empty for any other). */
  checks: readonly CheckRowView[];
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}

/**
 * One registry gateway as one card: its name and who runs it with the two actions beside them, its tools (plain
 * name, one line, price in dollars, online or offline), then the one setup disclosure for
* developers. Its id is the gateway's id, so /tools#public-test-gateway (the /status redirect) lands on it.
 */
export function GatewayCard({ view, checks, lang, t, common }: GatewayCardProps) {
  const nameId = `${view.id}-name`;
  const noteId = `${view.id}-test-tokens-note`;
  return (
    <article id={view.id} aria-labelledby={nameId} className="scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-col gap-6 px-6 py-6 sm:px-8 sm:py-7 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h3 id={nameId} className="text-balance text-heading">
            {view.name}
          </h3>
          <p className="mt-1.5 text-sm text-muted-foreground">{view.runBy}</p>
        </div>
        {(view.presetHref !== null || view.testnet) && (
          <div className="flex flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-3">
              {view.presetHref !== null && (
                <Button asChild size="lg" className="group">
                  <Link href={localizedHref(lang, view.presetHref)}>
                    {t.card.addToAgent}
                    <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
                  </Link>
                </Button>
              )}
              {view.testnet && (
                <Button asChild size="lg" variant="outline">
                  <SmartLink href={TEST_TOKENS_URL} aria-describedby={noteId}>
                    {common.facts.requestTestTokens}
                  </SmartLink>
                </Button>
              )}
            </div>
            {view.testnet && (
              <p id={noteId} className="text-pretty text-sm text-muted-foreground lg:text-right">
                {common.facts.testTokensNote}
              </p>
            )}
          </div>
        )}
      </div>

      <ToolList rows={view.rows} caption={format(t.card.tableCaption, { gateway: view.name })} t={t.card} />
      {view.unread !== null && <p className="border-t border-border px-6 py-4 text-sm text-muted-foreground sm:px-8">{view.unread}</p>}

      <SetupDetails view={view} checks={checks} lang={lang} t={t.setup} />
    </article>
  );
}
