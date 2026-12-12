import * as React from "react";
import { parseTermSpec } from "@/lib/shared/glossary";
import { GlossaryTerm } from "./glossary-term";

/**
 * The `term` renderer for rich(): <term>key</term> or <term>key|shown text</term> becomes a GlossaryTerm. This
 * module has no "use client" on purpose, so server components can call it (GlossaryTerm itself is a client
 * component).
 *
 *   rich(t.lead, { term: renderTerm, strong: (s) => <span className="text-foreground">{s}</span> })
 */
export function renderTerm(inner: string): React.ReactNode {
  const { key, display } = parseTermSpec(inner);
  return <GlossaryTerm term={key}>{display}</GlossaryTerm>;
}
