import Link from "next/link";
import { SectionHeading } from "@/components/landing/section-heading";
import { ExternalLink } from "@/components/links";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatUtcDate } from "@/lib/format-date";
import { STATUS_REVIEWED_ON, STATUS_ROWS } from "@/lib/home-content";
import type { TextLink } from "@/lib/site";
import { cn } from "@/lib/utils";

const LINK = "font-medium text-foreground underline underline-offset-4 hover:text-primary";

/** Section 5: where CasCet stands today, one row per topic, each with a link to check it. */
export function StatusSection() {
  return (
    <section id="status" aria-labelledby="status-title" className="border-y border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading id="status-title" eyebrow="Status" title="Where CasCet stands">
          <p>
            Every line links to something you can check. Last reviewed:{" "}
            <time dateTime={STATUS_REVIEWED_ON}>{formatUtcDate(STATUS_REVIEWED_ON) ?? STATUS_REVIEWED_ON}</time>.
          </p>
        </SectionHeading>

        {/* Below `sm` the "Check it" column folds into "Today", so the table never scrolls sideways on a phone. */}
        <Table aria-labelledby="status-title" className="mt-10 text-sm">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-[30%] sm:w-[22%]">
                What
              </TableHead>
              <TableHead scope="col">Today</TableHead>
              <TableHead scope="col" className="hidden w-[26%] sm:table-cell">
                Check it
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {STATUS_ROWS.map((row) => (
              <TableRow key={row.what}>
                <TableHead scope="row" className="h-auto py-4 align-top text-sm font-medium text-foreground">
                  {row.what}
                </TableHead>
                <TableCell className="py-4 align-top leading-relaxed text-muted-foreground">
                  {row.today}
                  <CheckList links={row.checks} className="mt-2 sm:hidden" />
                </TableCell>
                <TableCell className="hidden py-4 align-top sm:table-cell">
                  <CheckList links={row.checks} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

function CheckList({ links, className }: { links: readonly TextLink[]; className?: string }) {
  return (
    <ul className={cn("space-y-1.5", className)}>
      {links.map((link) => (
        <li key={link.href}>
          <CheckLink link={link} />
        </li>
      ))}
    </ul>
  );
}

/**
 * A check link: another site in a new tab, a page of this site with next/link,
 * and an anchor on this page as a plain link, so the browser's hashchange opens
 * the FAQ item it points at (components/landing/faq-accordion.tsx).
 */
function CheckLink({ link }: { link: TextLink }) {
  if (link.href.startsWith("#")) {
    return (
      <a href={link.href} className={LINK}>
        {link.text}
      </a>
    );
  }
  if (link.href.startsWith("/")) {
    return (
      <Link href={link.href} className={LINK}>
        {link.text}
      </Link>
    );
  }
  return (
    <ExternalLink href={link.href} className={LINK}>
      {link.text}
    </ExternalLink>
  );
}
