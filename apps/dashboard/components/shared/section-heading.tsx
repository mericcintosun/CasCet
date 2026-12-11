import * as React from "react";
import { rich } from "@/components/i18n/rich";
import { cn } from "@/lib/utils";
import { renderTerm } from "./render-term";

export interface SectionHeadingProps {
  /** The heading's id, for the section's aria-labelledby. */
  id?: string;
  /** A dictionary string. <em> is the quiet second half of a two-tone title; <term> a glossary word. */
  title: string;
  /** One short lead (a string, or rich() output). */
  lead?: React.ReactNode;
  as?: "h2" | "h3";
  /** title: a section heading. heading: a panel or sub-section heading. */
  size?: "title" | "heading";
  className?: string;
  /** Shown beside the heading from lg (a link, a control, a live datum); under it below lg. */
  children?: React.ReactNode;
}

/**
 * The heading of a section in the v5 type scale: a two-tone, tightly tracked title (the dictionary's <em> part
 * in muted color, never a gradient), an optional lead in text-lead and an optional slot on the right. It sets
 * type only; each section chooses its own composition around it (design-v5.md §3).
 *
 *   <SectionHeading id="limits-title" title={t.limits.title} lead={t.limits.lead}><Link …/></SectionHeading>
 */
export function SectionHeading({ id, title, lead, as: Heading = "h2", size = "title", className, children }: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between", className)}>
      <div className="max-w-2xl">
        <Heading id={id} className={cn("text-balance", size === "title" ? "text-title" : "text-heading")}>
          {rich(title, { em: (s) => <span className="text-muted-foreground">{s}</span>, term: renderTerm })}
        </Heading>
        {lead && <p className="mt-4 max-w-[60ch] text-pretty text-lead text-muted-foreground">{lead}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}
