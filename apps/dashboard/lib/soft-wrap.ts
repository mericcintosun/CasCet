/**
 * Program text (a request, a route, a path) cut where a narrow column may break its line: after a space or a
 * slash, never at a hyphen or inside a name ("/.well-known/" stays whole, "get_cspr_market_data" too). Render
 * each chunk unbroken, with a <wbr> between them: the text and what a reader copies stay the same.
 */
export function softWrapChunks(text: string): string[] {
  return text.split(/(?<=[/ ])/).filter((chunk) => chunk !== "");
}
