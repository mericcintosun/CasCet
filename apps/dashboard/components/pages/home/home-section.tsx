import * as React from "react";
import { cn } from "@/lib/utils";

export interface HomeSectionProps {
  /** The section's anchor (#limits, #try-it…): links, the header and the command palette jump here. */
  id?: string;
  /** id of the section's heading, which names the region. */
  labelledBy: string;
  /** Start on a hairline: only where the composition needs the rule (design-v5.md §3). */
  rule?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** The frame every home section shares: the anchor with room for the sticky header, the vertical rhythm, the container. */
export function HomeSection({ id, labelledBy, rule = false, className, children }: HomeSectionProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("section-y scroll-mt-20", rule && "border-t border-border", className)}>
      <div className="site-container">{children}</div>
    </section>
  );
}
