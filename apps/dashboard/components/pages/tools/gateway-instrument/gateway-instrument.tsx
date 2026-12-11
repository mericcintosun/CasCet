import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { SmartLink } from "@/components/links";
import { Button } from "@/components/ui/button";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { TEST_TOKENS_URL } from "@/lib/site";
import type { GatewayView } from "@/lib/tools-view";
import { ProgramText } from "../program-text";
import { FactsStrip } from "./facts-strip";
import { PriceTable } from "./price-table";

export interface GatewayInstrumentProps {
  view: GatewayView;
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}

/**
 * One registry gateway as an instrument panel: its name and operator with its MCP URL to copy, a hairline
 * row of facts, the price table (rows open to what each 402 asks for), then the two actions with the payment
 * notes. Its id is the gateway's id, so /tools#public-test-gateway (the /status redirect) lands on it.
 */
export function GatewayInstrument({ view, lang, t, common }: GatewayInstrumentProps) {
  const nameId = `${view.id}-name`;
  const noteId = `${view.id}-test-tokens-note`;
  return (
    <article id={view.id} aria-labelledby={nameId} className="scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-col gap-6 px-6 py-6 sm:px-8 sm:py-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h3 id={nameId} className="text-balance text-heading">
            {view.name}
          </h3>
          <p className="mt-1.5 text-sm text-muted-foreground">{view.runBy}</p>
        </div>
        <div className="min-w-0 lg:w-[26rem]">
          <p className="font-mono text-label text-muted-foreground">{t.card.endpoint}</p>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/40 py-1 pl-3 pr-1">
            <code lang="en" className="min-w-0 flex-1 font-mono text-sm text-foreground">
              <ProgramText text={view.mcpUrl} />
            </code>
            <CopyButton text={view.mcpUrl} label={t.card.copyEndpoint} />
          </div>
        </div>
      </div>

      <FactsStrip view={view} t={t} />

      <PriceTable
        rows={view.rows}
        tokens={view.tokens.map((token) => token.symbol)}
        caption={format(t.card.tableCaption, { gateway: view.name })}
        lang={lang}
        t={t.card}
        idPrefix={view.id}
      />

      <div className="flex flex-col gap-6 border-t border-border px-6 py-6 sm:px-8 sm:py-7 lg:flex-row lg:items-center lg:justify-between">
        {(view.presetHref !== null || view.testnet) && (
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
        )}
        <div className="max-w-xl space-y-1 text-pretty text-sm leading-relaxed text-muted-foreground lg:max-w-md">
          <p>{view.paymentNote}</p>
          <p>{view.asOf}</p>
          {view.testnet && <p id={noteId}>{common.facts.testTokensNote}</p>}
        </div>
      </div>
    </article>
  );
}
