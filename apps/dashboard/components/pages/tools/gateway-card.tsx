import { Fragment } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Terminal } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { SmartLink } from "@/components/links";
import { IconTile } from "@/components/site/section";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GatewayPrices } from "@/lib/gateway-prices";
import type { Gateway } from "@/lib/gateways";
import type { Lang } from "@/lib/i18n/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { TEST_TOKENS_URL } from "@/lib/site";
import { CHECK_IDS, CHECK_INFO, FEE_PAYER_DOWN_MOTES, FEE_PAYER_UP_MOTES, STATUS_TTL_MS, formatCspr } from "@/lib/status";
import { checkCommands, hasLiveChecks, presetHrefFor } from "@/lib/tools-page";
import { LIVE_CHECKS_POLL_MS } from "@/lib/tools-status";
import {
  asOfText,
  checkRows,
  checksNotesText,
  gatewayName,
  localAmount,
  localPrice,
  networkName,
  paymentNoteText,
  toolDescription,
  type LocalPrice,
} from "@/lib/tools-view";
import { GatewayStatusBadge } from "@/components/site/gateway-status-badge";
import { LiveChecks } from "./live-checks";

/** CopyButton on an always-dark terminal card (design kit 2.3, CodeBlock). */
const TERM_COPY = "border-white/15 bg-white/5 text-white/70 hover:border-white/30 hover:text-white focus-visible:ring-white/60";

/** "$0.01 · 5.85 WCSPR or 0.5 CX402", with each amount kept on one line. */
function Price({ price, or }: { price: LocalPrice; or: string }) {
  if (price.kind === "unavailable") return <span className="text-muted-foreground">{price.text}</span>;
  return (
    <span className="font-mono text-[13px]">
      {price.usd !== null && (
        <>
          <span className="font-medium text-primary">{price.usd}</span>
          <span className="text-muted-foreground"> · </span>
        </>
      )}
      {price.tokens.map((token, i) => (
        <Fragment key={token}>
          {i > 0 && <span className="font-sans text-muted-foreground"> {or} </span>}
          <span className="whitespace-nowrap text-foreground">{token}</span>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * One registry gateway on /tools, in the old glowing card: a mono header with the live indicator, its name and MCP
 * address, the tools table with live prices, the payment notes and the two buttons. Below it, two closed folds in
 * the FAQ accordion style: tools.checks (the old /status overall card and table) and tools.checkYourself (terminal
 * cards with the same requests). Its id is the card's id, so /tools#public-test-gateway scrolls to it.
 */
export function GatewayCard({
  gateway,
  prices,
  lang,
  t,
  common,
}: {
  gateway: Gateway;
  prices: GatewayPrices | null;
  lang: Lang;
  t: ToolsDictionary;
  common: CommonDictionary;
}) {
  const live = hasLiveChecks(gateway);
  const presetHref = presetHrefFor(gateway);
  const testnet = gateway.network === "casper:casper-test";
  const name = gatewayName(gateway, t);
  const noteId = `${gateway.id}-test-tokens-note`;
  const rows = checkRows(CHECK_IDS, t, CHECK_INFO, {
    facilitator: gateway.feePayer.facilitator,
    upCspr: localAmount(formatCspr(FEE_PAYER_UP_MOTES), lang),
    downCspr: localAmount(formatCspr(FEE_PAYER_DOWN_MOTES), lang),
  });
  const commands = checkCommands(gateway);
  const commandText = [t.checkYourself.list, t.checkYourself.unpaid];

  return (
    <div id={gateway.id} className="scroll-mt-24">
      <article className="glow-primary rounded-2xl border border-border bg-background/70 p-5 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs text-muted-foreground">
            {format(t.card.runBy, { operator: gateway.operator, network: networkName(gateway.network, t) })}
          </p>
          {live && <GatewayStatusBadge label={name} />}
        </div>
        <h3 className="text-balance text-2xl font-semibold tracking-tight">{name}</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          {t.card.endpoint}{" "}
          <code className="font-mono text-foreground [overflow-wrap:anywhere]">{gateway.mcpUrl}</code>
        </p>

        <div className="mt-6 overflow-hidden rounded-lg border border-border bg-card">
          <Table>
            <caption className="sr-only">{format(t.card.tableCaption, { gateway: name })}</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="px-4">
                  {t.card.colTool}
                </TableHead>
                <TableHead scope="col" className="hidden w-[40%] px-4 text-right sm:table-cell">
                  {t.card.colPrice}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gateway.tools.map((tool) => {
                const price = localPrice(
                  prices?.tools.find((p) => p.toolId === tool.id),
                  prices !== null,
                  t.card,
                  lang,
                );
                const description = toolDescription(tool.id, t);
                return (
                  <TableRow key={tool.id} className="hover:bg-card/40">
                    <TableCell className="px-4 py-4 align-top">
                      <code className="font-mono text-sm font-medium text-foreground [overflow-wrap:anywhere]">{tool.id}</code>
                      {description === null ? (
                        <p lang="en" className="mt-1 text-sm text-muted-foreground">
                          {tool.description}
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
                      )}
                      <p className="mt-2 text-sm sm:hidden">
                        <span className="sr-only">{t.card.priceSr} </span>
                        <Price price={price} or={t.card.or} />
                      </p>
                    </TableCell>
                    <TableCell className="hidden px-4 py-4 text-right align-top text-sm sm:table-cell">
                      <Price price={price} or={t.card.or} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <div className="mt-3 space-y-1 text-xs text-muted-foreground">
          <p>{paymentNoteText(gateway, t)}</p>
          <p>{asOfText(prices, t, lang)}</p>
        </div>

        {(presetHref !== null || testnet) && (
          <div className="mt-7 flex flex-wrap gap-3">
            {presetHref !== null && (
              <Button asChild size="lg" className="gap-2">
                <Link href={localizedHref(lang, presetHref)}>
                  {t.card.addToAgent}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {testnet && (
              <Button asChild size="lg" variant="outline" className="gap-2">
                <SmartLink href={TEST_TOKENS_URL} aria-describedby={noteId}>
                  {common.facts.requestTestTokens}
                </SmartLink>
              </Button>
            )}
          </div>
        )}
        <div className="mt-4 space-y-1 text-sm leading-relaxed text-muted-foreground">
          {testnet && <p id={noteId}>{common.facts.testTokensNote}</p>}
          <p>{t.card.settleLatency}</p>
        </div>
      </article>

      {live && (
        <Accordion type="multiple" className="mt-6 text-left">
          <AccordionItem value="live-checks">
            <AccordionTrigger>
              <span className="flex items-center gap-3">
                <IconTile icon={Activity} />
                {t.checks.trigger}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pr-0">
              <LiveChecks rows={rows} ttlMs={STATUS_TTL_MS} t={t.checks} />
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-muted-foreground">
                {checksNotesText(t.checks.notes, STATUS_TTL_MS, LIVE_CHECKS_POLL_MS).map((note) => (
                  <li key={note} className="flex gap-2.5">
                    <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                    {note}
                  </li>
                ))}
                <li className="flex gap-2.5">
                  <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                  <span>
                    {t.checks.json}{" "}
                    <Link href="/api/status" prefetch={false} className="font-mono text-xs text-primary underline-offset-4 hover:underline">
                      /api/status
                    </Link>
                  </span>
                </li>
              </ul>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="check-yourself">
            <AccordionTrigger>
              <span className="flex items-center gap-3">
                <IconTile icon={Terminal} />
                {t.checkYourself.title}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pr-0">
              <p className="mb-4">{t.checkYourself.lead}</p>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {commands.map((command, i) => {
                  const text = commandText[i] ?? t.checkYourself.list;
                  const whatId = `${gateway.id}-command-${i + 1}`;
                  return (
                    <div
                      key={command.code}
                      role="group"
                      aria-labelledby={whatId}
                      className="group relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[hsl(228_16%_7%)]"
                    >
                      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-warning/60" />
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success/60" />
                        <span id={whatId} className="ml-2 min-w-0 flex-1 font-mono text-[11px] text-white/60">
                          {text.what}
                        </span>
                        <CopyButton text={command.code} label={text.copyLabel} className={TERM_COPY} />
                      </div>
                      <pre lang="en" className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-[#C6F94E]">
                        <code>{command.code}</code>
                      </pre>
                    </div>
                  );
                })}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </div>
  );
}
