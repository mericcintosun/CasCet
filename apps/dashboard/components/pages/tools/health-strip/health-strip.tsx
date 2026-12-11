import Link from "next/link";
import { SectionHeading } from "@/components/shared/section-heading";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import type { CheckRowView } from "@/lib/tools-view";
import { CheckSegments } from "./check-segments";
import { CheckSummary } from "./check-summary";

export interface HealthStripProps {
  /** The section's id: the anchor of the header panel's link to the checks (and of the command palette). */
  id: string;
  rows: readonly CheckRowView[];
  /** checksNotesText(): how often the checks run, that no history is kept, that nothing is paid. */
  notes: readonly string[];
  /** The JSON report the strip reads. */
  jsonHref: string;
  t: ToolsDictionary["checks"];
}

/**
 * The live checks of the public test gateway: a two-tone heading with the one-sentence result and "Check again"
 * beside it, the strip of five segments, and the notes that keep the numbers honest as small print.
 */
export function HealthStrip({ id, rows, notes, jsonHref, t }: HealthStripProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <SectionHeading id={titleId} title={t.title} lead={t.lead}>
          <CheckSummary t={t} />
        </SectionHeading>
        <CheckSegments rows={rows} t={t} className="mt-10 sm:mt-14" />
        <ul className="mt-8 grid gap-x-8 gap-y-4 text-sm leading-relaxed text-muted-foreground md:grid-cols-2 lg:grid-cols-4">
          {notes.map((note) => (
            <li key={note} className="text-pretty border-t border-border pt-4">
              {note}
            </li>
          ))}
          <li className="border-t border-border pt-4">
            {t.json}{" "}
            <Link
              href={jsonHref}
              prefetch={false}
              className="rounded-sm font-mono text-xs text-foreground underline decoration-muted-foreground/60 underline-offset-4 transition-colors duration-micro hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {jsonHref}
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
