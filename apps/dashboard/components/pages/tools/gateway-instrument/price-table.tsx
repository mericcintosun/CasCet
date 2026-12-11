"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { NumberTicker } from "@/components/motion/number-ticker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Lang } from "@/lib/i18n/config";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import type { ToolRowView } from "@/lib/tools-view";
import { cn } from "@/lib/utils";
import { ProgramText } from "../program-text";
import { RawAmount } from "./raw-amount";

export interface PriceTableProps {
  rows: readonly ToolRowView[];
  /** The gateway's token symbols, in its order: one price column each. */
  tokens: readonly string[];
  caption: string;
  lang: Lang;
  t: ToolsDictionary["card"];
  /** Prefix of the detail rows' ids (the gateway id), unique on the page. */
  idPrefix: string;
}

/**
 * The gateway's paid tools and the price of one call, in US dollars and in each token (NumberTicker counts
 * them in when the table scrolls into view). A row opens, by its tool button or a click anywhere on it, to what
 * its 402 asks for: the request and each price in raw units with the decimal point marked. Several rows can be
 * open at once. Narrow screens show the prices on one line under the tool.
 */
export function PriceTable({ rows, tokens, caption, lang, t, idPrefix }: PriceTableProps) {
  const [open, setOpen] = React.useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Table className="min-w-full">
      <caption className="sr-only">{caption}</caption>
      <TableHeader>
        <TableRow className="border-border hover:bg-transparent">
          <TableHead scope="col" className="h-11 px-6 font-mono text-label font-normal sm:px-8">
            {t.colTool}
          </TableHead>
          <TableHead scope="col" className="hidden h-11 w-40 whitespace-nowrap px-4 text-right font-mono text-label font-normal md:table-cell">
            {t.colPrice}
          </TableHead>
          {tokens.map((symbol, i) => (
            <TableHead
              key={symbol}
              scope="col"
              className={cn("hidden h-11 w-28 px-4 text-right font-mono text-label font-normal md:table-cell", i === tokens.length - 1 && "pr-6 sm:pr-8")}
            >
              {symbol}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      {rows.map((row) => (
        <ToolRow key={row.id} row={row} tokens={tokens} lang={lang} t={t} open={open.has(row.id)} onToggle={() => toggle(row.id)} detailsId={`${idPrefix}-${row.id}-402`} />
      ))}
    </Table>
  );
}

interface ToolRowProps {
  row: ToolRowView;
  tokens: readonly string[];
  lang: Lang;
  t: ToolsDictionary["card"];
  open: boolean;
  onToggle: () => void;
  detailsId: string;
}

function ToolRow({ row, tokens, lang, t, open, onToggle, detailsId }: ToolRowProps) {
  const reduce = useReducedMotionAfterMount();
  const columns = 2 + tokens.length;
  const last = tokens.length - 1;

  return (
    <TableBody className="border-b border-border last:border-0">
      <TableRow
        data-open={open}
        onClick={() => {
          // A click that selected text (a price to copy) does not toggle the row.
          if (window.getSelection()?.type === "Range") return;
          onToggle();
        }}
        className="group/row cursor-pointer border-0 hover:bg-muted/40 data-[open=true]:bg-muted/30"
      >
        <TableHead scope="row" className="h-auto px-6 py-5 align-top font-normal text-foreground sm:px-8">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={format(t.details.toggle, { tool: row.id })}
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
            className="-mx-1.5 -my-1 inline-flex max-w-full items-center gap-2 rounded-md px-1.5 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <ChevronRight
              aria-hidden
              className={cn(
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-short ease-out-expo group-hover/row:text-foreground",
                open && "rotate-90 text-foreground",
              )}
            />
            <code className="font-mono text-sm font-medium text-foreground [overflow-wrap:anywhere]">{row.id}</code>
          </button>
          <p lang={row.descriptionInEnglish ? "en" : undefined} className="mt-1.5 max-w-[56ch] pl-6 text-sm leading-relaxed text-muted-foreground">
            {row.description}
          </p>
          <p className="mt-2 pl-6 font-mono text-[13px] text-foreground md:hidden">
            <span className="sr-only">{t.priceSr} </span>
            {row.line}
          </p>
        </TableHead>
        {row.stateText !== null ? (
          <TableCell colSpan={columns - 1} className="hidden px-4 py-5 pr-6 text-right align-top text-sm text-muted-foreground sm:pr-8 md:table-cell">
            {row.stateText}
          </TableCell>
        ) : (
          <>
            <TableCell className="hidden px-4 py-5 text-right align-top font-mono text-sm font-semibold md:table-cell">
              {row.usd ? <NumberTicker value={row.usd.ticker.value} decimals={row.usd.ticker.decimals} locale={lang} prefix="$" /> : <Dash />}
            </TableCell>
            {row.prices.map((price, i) => (
              <TableCell
                key={tokens[i] ?? i}
                className={cn("hidden px-4 py-5 text-right align-top font-mono text-sm md:table-cell", i === last && "pr-6 sm:pr-8")}
              >
                {price ? <NumberTicker value={price.ticker.value} decimals={price.ticker.decimals} locale={lang} /> : <Dash />}
              </TableCell>
            ))}
          </>
        )}
      </TableRow>
      <AnimatePresence initial={false}>
        {open && (
          <TableRow key="details" id={detailsId} className="border-0 hover:bg-transparent">
            <TableCell colSpan={columns} className="p-0">
              <m.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: reduce ? 0 : DURATION.base, ease: EASE.standard }}
                className="overflow-hidden"
              >
                <Details row={row} t={t} />
              </m.div>
            </TableCell>
          </TableRow>
        )}
      </AnimatePresence>
    </TableBody>
  );
}

/** What the tool's 402 asks for: the request, then each price in raw units. */
function Details({ row, t }: { row: ToolRowView; t: ToolsDictionary["card"] }) {
  const prices = row.prices.filter((price) => price !== null);
  return (
    <div className="px-6 pb-6 sm:px-8">
      <div className="ml-6 grid gap-x-10 gap-y-5 rounded-xl border border-border bg-muted/40 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="min-w-0">
          <p className="font-mono text-label text-muted-foreground">{t.details.route}</p>
          <code lang="en" className="mt-1.5 block font-mono text-sm text-foreground">
            <ProgramText text={row.request} />
          </code>
        </div>
        {prices.length > 0 && (
          <div className="min-w-0">
            <p className="font-mono text-label text-muted-foreground">{t.details.title}</p>
            <ul className="mt-1.5 space-y-2">
              {prices.map((price) => (
                <li key={price.symbol} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                  <span className="w-14 shrink-0 font-mono text-muted-foreground">{price.symbol}</span>
                  {/* Right-aligned to one width, so the decimal marks of the tokens line up. */}
                  <RawAmount raw={price.raw} decimals={price.decimals} className="min-w-[13ch] justify-end text-sm" />
                  <span className="font-mono text-foreground">
                    = {price.amount} {price.symbol}
                  </span>
                  <span className="basis-full pl-[4.25rem] font-mono text-label text-muted-foreground sm:basis-auto sm:pl-0">
                    {t.details.raw} · {format(t.details.decimals, { decimals: price.decimals })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function Dash() {
  return (
    <span aria-hidden className="text-muted-foreground">
      —
    </span>
  );
}
