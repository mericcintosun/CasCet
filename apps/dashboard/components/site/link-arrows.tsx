import * as React from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The arrows after the chrome's links. Each nudges toward where the link goes while the nearest `group` around it is
 * hovered, and stays still with reduced motion. Decorative: the link text (and ExternalLink's "opens in a new tab")
 * says it all.
 */

/** After a link to a page of this site and on the main buttons: 2px forward. */
export function ForwardArrow({ className }: { className?: string }) {
  return (
    <ArrowRight
      aria-hidden
      className={cn("h-4 w-4 shrink-0 transition-transform duration-short ease-out-expo motion-safe:group-hover:translate-x-0.5", className)}
    />
  );
}

/** After a link to another site: 1px up and right. */
export function OutArrow({ className }: { className?: string }) {
  return (
    <ArrowUpRight
      aria-hidden
      className={cn(
        "inline-block h-3 w-3 shrink-0 opacity-60 transition-transform duration-short ease-out-expo motion-safe:group-hover:-translate-y-px motion-safe:group-hover:translate-x-px",
        className,
      )}
    />
  );
}

/**
 * Link text that wraps like text, with the arrow glued to its last word: a long Turkish label breaks between words
 * and the arrow never lands on a line of its own.
 */
export function TextWithArrow({ text, arrow }: { text: string; arrow: React.ReactNode }) {
  const cut = text.lastIndexOf(" ") + 1;
  return (
    <>
      {text.slice(0, cut)}
      <span className="whitespace-nowrap">
        {text.slice(cut)}
        {arrow}
      </span>
    </>
  );
}
