import * as React from "react";
import { parseRich, type RichTag } from "@/lib/i18n/format";

/**
 * Renders a dictionary string with <em>, <link>… parts. The caller decides what each tag becomes, so styles
 * and URLs stay in code:  rich(t.beat2, { em: (s) => <span className="text-gradient">{s}</span> })
 * Works in server and client components (no hooks).
 */
export function rich(text: string, renderers: Partial<Record<RichTag, (inner: string) => React.ReactNode>>): React.ReactNode {
  return parseRich(text).map((part, i) => {
    if (part.tag === null) return <React.Fragment key={i}>{part.text}</React.Fragment>;
    const render = renderers[part.tag];
    if (!render) throw new Error(`rich: no renderer for <${part.tag}> in "${text}"`);
    return <React.Fragment key={i}>{render(part.text)}</React.Fragment>;
  });
}
