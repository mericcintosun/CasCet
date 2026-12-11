import * as React from "react";
import { format, parseRich, type RichTag } from "@/lib/i18n/format";

/**
 * rich(format(text, values)) in the safe order: the markup of the dictionary string is parsed first and the
 * values are filled in afterwards, so a value may contain "<" or ">" (a command such as
 * `account-hash <public-key>`) without being read as markup.
 */
type Values = Readonly<Record<string, string | number>>;
type Renderers = Partial<Record<RichTag, (inner: string) => React.ReactNode>>;

export function richFormat(text: string, values: Values, renderers: Renderers): React.ReactNode {
  return parseRich(text).map((part, i) => {
    const filled = format(part.text, values);
    if (part.tag === null) return <React.Fragment key={i}>{filled}</React.Fragment>;
    const render = renderers[part.tag];
    if (!render) throw new Error(`richFormat: no renderer for <${part.tag}> in "${text}"`);
    return <React.Fragment key={i}>{render(filled)}</React.Fragment>;
  });
}
