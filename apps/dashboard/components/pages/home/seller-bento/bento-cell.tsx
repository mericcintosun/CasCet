import * as React from "react";
import { Spotlight } from "@/components/motion/spotlight";
import { cn } from "@/lib/utils";

export interface BentoCellProps {
  title: React.ReactNode;
  /** One or two short sentences under the title. */
  body?: React.ReactNode;
  className?: string;
  /** The cell's live micro-visual. */
  children: React.ReactNode;
}

/** One cell of the seller bento: a card the mouse lights up, with its title and text above its own small instrument. */
export function BentoCell({ title, body, className, children }: BentoCellProps) {
  return (
    <Spotlight className={cn("flex flex-col rounded-2xl border border-border bg-card p-6 transition-colors duration-base hover:border-primary/30 sm:p-7", className)}>
      <h3 className="text-heading">{title}</h3>
      {body && <p className="mt-2 max-w-[48ch] text-pretty text-sm leading-relaxed text-muted-foreground">{body}</p>}
      <div className="mt-6 flex flex-1 flex-col justify-end">{children}</div>
    </Spotlight>
  );
}
