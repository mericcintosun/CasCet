"use client";

import * as React from "react";
import type { GlossaryKey } from "@/lib/shared/glossary";
import type { GlossaryDictionary } from "@/lib/i18n/en/glossary";
import { cn } from "@/lib/utils";
import { HoverPopover } from "./hover-popover";

const GlossaryContext = React.createContext<GlossaryDictionary | null>(null);

/** Set once by app/[lang]/layout.tsx with getDictionary(lang).glossary, so any GlossaryTerm can explain itself. */
export function GlossaryProvider({ glossary, children }: { glossary: GlossaryDictionary; children: React.ReactNode }) {
  return <GlossaryContext.Provider value={glossary}>{children}</GlossaryContext.Provider>;
}

export function useGlossary(): GlossaryDictionary {
  const value = React.useContext(GlossaryContext);
  if (!value) throw new Error("useGlossary() needs <GlossaryProvider> (app/[lang]/layout.tsx)");
  return value;
}

export interface GlossaryTermProps {
  term: GlossaryKey;
  /** The word as the sentence writes it ("gateway'i"); default: the glossary's title form ("Gateway"), for chips. */
  children?: React.ReactNode;
  /** chip: a bordered pill for a "Words we use" row instead of an inline word. */
  variant?: "inline" | "chip";
  className?: string;
}

/**
 * A word with its explanation one hover, tap or keypress away (HoverPopover). Inline it reads as text with a
 * dotted underline; as a chip it is a small bordered button. In dictionary strings write <term>key</term> and
 * render with renderTerm (components/shared/render-term.tsx).
 *
 *   <GlossaryTerm term="x402" />          <GlossaryTerm term="gateway">gateway'i</GlossaryTerm>
 */
export function GlossaryTerm({ term, children, variant = "inline", className }: GlossaryTermProps) {
  const entry = useGlossary().terms[term];
  return (
    <HoverPopover
      trigger={children ?? entry.term}
      side="top"
      triggerClassName={cn(
        variant === "inline" &&
          "inline cursor-help text-left underline decoration-muted-foreground/60 decoration-dotted decoration-1 underline-offset-[3px] transition-colors duration-micro hover:decoration-primary",
        variant === "chip" &&
          "inline-flex h-8 items-center rounded-md border border-border px-3 font-mono text-xs text-muted-foreground transition-colors duration-micro hover:border-primary/50 hover:text-foreground data-[state=open]:border-primary/60 data-[state=open]:text-foreground",
        className,
      )}
    >
      <p className="font-medium text-foreground">{entry.term}</p>
      <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{entry.definition}</p>
    </HoverPopover>
  );
}
