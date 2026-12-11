/**
 * The glossary: the words of CasCet that a visitor may not know, explained on demand in a popover
 * (components/shared/glossary-term.tsx). Their texts live in lib/i18n/{en,tr}/glossary.ts.
 *
 * In a dictionary string a glossary word is marked <term>key</term>, or <term>key|shown text</term> when the
 * page shows another form of the word (a Turkish suffix, a plural, a capital): "<term>gateway|gateway'i</term>".
 * <term>key</term> alone shows the key as an English sentence writes it mid-line ("gateway", "MCP").
 * Render it with rich(text, { term: renderTerm }) (components/shared/render-term.tsx).
 */
export const GLOSSARY_KEYS = ["x402", "mcp", "wcspr", "facilitator", "testnet", "gateway", "bridge"] as const;
export type GlossaryKey = (typeof GLOSSARY_KEYS)[number];

/** How <term>key</term> is shown without a "|" text: product names keep their capitals, other keys show as is. */
const SHOWN_AS: Readonly<Partial<Record<GlossaryKey, string>>> = { mcp: "MCP", wcspr: "WCSPR" };

export function isGlossaryKey(value: string): value is GlossaryKey {
  return (GLOSSARY_KEYS as readonly string[]).includes(value);
}

export interface TermSpec {
  key: GlossaryKey;
  /** The text shown on the page: the part after "|", or the key as a sentence writes it ("MCP", "gateway"). */
  display: string;
}

/** "gateway|gateway'i" → { key: "gateway", display: "gateway'i" }; "mcp" → { key: "mcp", display: "MCP" }. Unknown keys throw. */
export function parseTermSpec(inner: string): TermSpec {
  const bar = inner.indexOf("|");
  const key = (bar < 0 ? inner : inner.slice(0, bar)).trim();
  const display = bar >= 0 ? inner.slice(bar + 1) : isGlossaryKey(key) ? (SHOWN_AS[key] ?? key) : key;
  if (!isGlossaryKey(key)) throw new Error(`glossary: unknown term "${key}" in <term>${inner}</term>`);
  if (display.trim() === "") throw new Error(`glossary: empty text in <term>${inner}</term>`);
  return { key, display };
}

/** The inner texts of every <term>…</term> in a dictionary string (for tests and tooling). */
export function termSpecsIn(text: string): string[] {
  return [...text.matchAll(/<term>([^<]*)<\/term>/g)].map((match) => match[1]!);
}
