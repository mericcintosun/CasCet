/**
 * The two markups a dictionary string may use, and nothing else:
 *   {name}          a value the code fills in (a number, a price, a date): format(t.limit, { amount: "12" })
 *   <tag>text</tag> a part the component styles or links: em, strong, code, link, link2 (no nesting, no attributes),
 *                   and term: a glossary word, <term>x402</term> or <term>gateway|gateway'i</term> (lib/shared/glossary.ts)
 * URLs, commands, ids and numbers never live in a dictionary: the component supplies them.
 */
export const RICH_TAGS = ["em", "strong", "code", "link", "link2", "term"] as const;
export type RichTag = (typeof RICH_TAGS)[number];

export type RichPart = { tag: null; text: string } | { tag: RichTag; text: string };

/** "{amount} per call" + { amount: "12" } → "12 per call". A placeholder without a value throws. */
export function format(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    if (!(name in values)) throw new Error(`format: no value for {${name}} in "${template}"`);
    return String(values[name]);
  });
}

/** "Pay <em>only</em> who you allow" → [{tag:null,"Pay "},{tag:"em","only"},{tag:null," who you allow"}]. Bad markup throws. */
export function parseRich(text: string): RichPart[] {
  const parts: RichPart[] = [];
  const re = /<(\w+)>([^<]*)<\/(\w+)>/g;
  let last = 0;
  for (const match of text.matchAll(re)) {
    const [whole, open, inner, close] = match;
    if (open !== close || !(RICH_TAGS as readonly string[]).includes(open)) throw new Error(`parseRich: bad tag <${open}>…</${close}> in "${text}"`);
    if (match.index > last) parts.push({ tag: null, text: text.slice(last, match.index) });
    parts.push({ tag: open as RichTag, text: inner });
    last = match.index + whole.length;
  }
  if (last < text.length) parts.push({ tag: null, text: text.slice(last) });
  if (parts.some((p) => p.tag === null && /[<>]/.test(p.text))) throw new Error(`parseRich: stray < or > in "${text}"`);
  return parts;
}
