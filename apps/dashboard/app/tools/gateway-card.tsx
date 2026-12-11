import { Fragment } from "react";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { GatewayStatusBadge } from "@/components/gateway-status-badge";
import { SmartLink } from "@/components/links";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GatewayPrices } from "@/lib/gateway-prices";
import { NETWORK_LABELS, type Gateway } from "@/lib/gateways";
import { TEST_TOKENS_LABEL, TEST_TOKENS_NOTE, TEST_TOKENS_URL } from "@/lib/site";
import { CHECK_IDS, CHECK_INFO, STATUS_TTL_MS } from "@/lib/status";
import {
  TOOLS_COPY,
  checkCommands,
  checksNotes,
  hasLiveChecks,
  paymentNote,
  presetHrefFor,
  priceView,
  pricesAsOfText,
  type PriceView,
} from "@/lib/tools-page";
import { LiveChecks, type CheckRow } from "./live-checks";

/** The checks in report order, as people read them. Plain data, so the client panel gets them as props. */
const CHECK_ROWS: CheckRow[] = CHECK_IDS.map((id) => ({ id, ...CHECK_INFO[id] }));

/** "$0.01 · 5.85 WCSPR or 0.5 CX402", with each amount kept on one line. */
function Price({ view }: { view: PriceView }) {
  if (view.kind === "unavailable") return <span className="text-muted-foreground">{view.text}</span>;
  return (
    <>
      {view.usd !== null && (
        <>
          <span className="font-medium text-foreground">{view.usd}</span>
          <span className="text-muted-foreground"> · </span>
        </>
      )}
      {view.tokens.map((token, i) => (
        <Fragment key={token}>
          {i > 0 && <span className="text-muted-foreground"> or </span>}
          <span className="whitespace-nowrap text-muted-foreground">{token}</span>
        </Fragment>
      ))}
    </>
  );
}

/** The closed "Live checks" panel: the results from /api/status, how they are made, and the same requests to run yourself. */
function LiveChecksPanel({ gateway }: { gateway: Gateway }) {
  return (
    <Accordion type="single" collapsible className="mt-6 border-t">
      <AccordionItem value="live-checks" className="border-b-0">
        {/* An h4 under the card's h3, so heading navigation keeps each gateway's checks inside its card. */}
        <AccordionTrigger headingLevel={4}>{TOOLS_COPY.liveChecks}</AccordionTrigger>
        <AccordionContent className="pr-0">
          <LiveChecks rows={CHECK_ROWS} ttlMs={STATUS_TTL_MS} />

          <ul className="mt-6 list-disc space-y-1.5 pl-5 text-sm">
            {checksNotes().map((note) => (
              <li key={note}>{note}</li>
            ))}
            <li>
              The same report as JSON:{" "}
              <Link href="/api/status" prefetch={false} className="font-mono text-xs text-primary underline underline-offset-4">
                /api/status
              </Link>
            </li>
          </ul>

          <h5 className="mt-6 text-sm font-semibold text-foreground">{TOOLS_COPY.checkYourself}</h5>
          <p className="mt-1 text-sm">{TOOLS_COPY.checkYourselfLead}</p>
          <div className="mt-3 space-y-4">
            {checkCommands(gateway).map((command, i) => {
              // The group's name says what each command does; each copy button names its command.
              const whatId = `${gateway.id}-command-${i + 1}`;
              return (
                <div key={command.code} role="group" aria-labelledby={whatId} className="min-w-0">
                  <p id={whatId} className="mb-1.5 text-sm">
                    {command.what}
                  </p>
                  <div className="flex items-start gap-2">
                    <pre className="min-w-0 flex-1 whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">
                      <code>{command.code}</code>
                    </pre>
                    <CopyButton text={command.code} label={command.label} className="shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/**
 * One registry gateway on /tools. Its id is the card's id, so /tools#<id>
 * scrolls to it (/status redirects to /tools#public-test-gateway). Names,
 * operator, tool descriptions and token names come from lib/gateways.ts; from
 * the gateway only its checked prices and, for the gateway /api/status checks,
 * the live state.
 */
export function GatewayCard({ gateway, prices }: { gateway: Gateway; prices: GatewayPrices | null }) {
  const live = hasLiveChecks(gateway);
  const presetHref = presetHrefFor(gateway);
  const testnet = gateway.network === "casper:casper-test";
  return (
    <Card id={gateway.id}>
      <CardHeader className="gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:space-y-0 sm:p-6">
        <div className="min-w-0 space-y-1.5">
          <CardTitle className="text-lg">
            <h3>{gateway.name}</h3>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Run by {gateway.operator} on {NETWORK_LABELS[gateway.network]}
          </p>
          <p className="text-xs text-muted-foreground">
            MCP endpoint <code className="font-mono text-foreground [overflow-wrap:anywhere]">{gateway.mcpUrl}</code>
          </p>
        </div>
        {live && <GatewayStatusBadge label={gateway.name} className="shrink-0" />}
      </CardHeader>

      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        <Table>
          <caption className="sr-only">Paid tools of the {gateway.name}, with the price of one call</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Tool</TableHead>
              <TableHead scope="col" className="hidden w-[38%] text-right sm:table-cell">
                Price per call
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gateway.tools.map((tool) => {
              const view = priceView(
                prices?.tools.find((t) => t.toolId === tool.id),
                prices !== null,
              );
              return (
                <TableRow key={tool.id} className="hover:bg-transparent">
                  <TableCell className="align-top">
                    <code className="font-mono text-sm font-medium text-foreground [overflow-wrap:anywhere]">{tool.id}</code>
                    <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
                    <p className="mt-2 text-sm sm:hidden">
                      <span className="sr-only">Price per call: </span>
                      <Price view={view} />
                    </p>
                  </TableCell>
                  <TableCell className="hidden text-right align-top text-sm sm:table-cell">
                    <Price view={view} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="mt-3 space-y-1 text-xs text-muted-foreground">
          <p>{paymentNote(gateway)}</p>
          <p>{pricesAsOfText(prices)}</p>
        </div>

        {(presetHref !== null || testnet) && (
          <div className="mt-6 flex flex-wrap gap-3">
            {presetHref !== null && (
              <Button asChild>
                <Link href={presetHref}>{TOOLS_COPY.addToAgent}</Link>
              </Button>
            )}
            {testnet && (
              <Button asChild variant="outline">
                <SmartLink href={TEST_TOKENS_URL} aria-describedby={`${gateway.id}-test-tokens-note`}>
                  {TEST_TOKENS_LABEL}
                </SmartLink>
              </Button>
            )}
          </div>
        )}
        {testnet && (
          <p id={`${gateway.id}-test-tokens-note`} className="mt-3 text-sm text-muted-foreground">
            {TEST_TOKENS_NOTE}
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">{TOOLS_COPY.settleLatency}</p>

        {live && <LiveChecksPanel gateway={gateway} />}
      </CardContent>
    </Card>
  );
}
