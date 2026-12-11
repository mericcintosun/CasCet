import * as React from "react";
import { format, parseRich, type RichTag } from "@/lib/i18n/format";

type Values = Readonly<Record<string, string | number>>;
type Renderers = Partial<Record<RichTag, (inner: string) => React.ReactNode>>;

/**
 * rich() of a formatted template, for values that may hold "<" or ">" (a flag such as
 * --accept-tool-changes=<sha256>): the template's markup is parsed first, then each part is filled in.
 */
export function richFormat(template: string, values: Values, renderers: Renderers): React.ReactNode {
  return parseRich(template).map((part, i) => {
    const text = format(part.text, values);
    if (part.tag === null) return <React.Fragment key={i}>{text}</React.Fragment>;
    const render = renderers[part.tag];
    if (!render) throw new Error(`richFormat: no renderer for <${part.tag}> in "${template}"`);
    return <React.Fragment key={i}>{render(text)}</React.Fragment>;
  });
}
