"use client";

import { LiveDot } from "@/components/shared/live-dot";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { toolOnline } from "@/lib/tools/health";
import type { ToolRowView } from "@/lib/tools/view";
import { cn } from "@/lib/utils";
import { usePanelHealth } from "../live-report";

export interface ToolListProps {
  rows: readonly ToolRowView[];
  caption: string;
  t: ToolsDictionary["card"];
}

/**
 * The gateway's paid tools: plain name and one line, the price of one call in dollars, and online or offline from
 * the live report once it arrives (lib/tools/health.ts). A real table for screen readers; narrow screens show the
 * price and the status on one line under the tool, and keep the column headings for screen readers only.
 */
export function ToolList({ rows, caption, t }: ToolListProps) {
  const health = usePanelHealth();
  return (
    <Table className="min-w-full">
      <caption className="sr-only">{caption}</caption>
      <TableHeader className="max-md:sr-only">
        <TableRow className="border-border hover:bg-transparent">
          <TableHead scope="col" className="h-11 px-6 text-sm font-normal text-muted-foreground sm:px-8">
            {t.colTool}
          </TableHead>
          <TableHead scope="col" className="hidden h-11 w-44 px-4 text-right text-sm font-normal text-muted-foreground md:table-cell">
            {t.colPrice}
          </TableHead>
          <TableHead scope="col" className="hidden h-11 w-40 px-6 text-sm font-normal text-muted-foreground sm:px-8 md:table-cell">
            {t.colStatus}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const online = toolOnline(row.state, health);
          const price = row.usd ?? (
            <span className="font-sans font-normal text-muted-foreground">{row.stateText}</span>
          );
          const status = (
            <span className={cn("inline-flex items-center gap-2", online ? "text-foreground" : "text-muted-foreground")}>
              <LiveDot tone={online ? "signal" : "idle"} pulse={false} />
              {online ? t.online : t.offline}
            </span>
          );
          return (
            <TableRow key={row.id} className="border-border transition-colors duration-micro hover:bg-muted/40">
              <TableHead scope="row" className="h-auto px-6 py-5 align-top font-normal sm:px-8">
                <span lang={row.nameIsId ? "en" : undefined} className={cn("text-base font-medium text-foreground", row.nameIsId && "font-mono text-sm")}>
                  {row.name}
                </span>
                <p lang={row.descriptionInEnglish ? "en" : undefined} className="mt-1 max-w-[56ch] text-pretty text-sm leading-relaxed text-muted-foreground">
                  {row.description}
                </p>
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm md:hidden">
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    <span className="sr-only">{t.priceSr} </span>
                    {price}
                  </span>
                  {status}
                </p>
              </TableHead>
              <TableCell className="hidden px-4 py-5 text-right align-top font-mono text-base font-semibold tabular-nums md:table-cell">{price}</TableCell>
              <TableCell className="hidden px-6 py-5 align-top text-sm sm:px-8 md:table-cell">{status}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
