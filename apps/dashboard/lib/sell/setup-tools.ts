/**
 * The priced tools of the /sell setup form (components/pages/sell/build-wizard): how its rows change, and what a
 * price is in the token's units. Pure, so lib/sell/setup-tools.test.ts can check it.
 */
import { usdPriceToTokenUnits } from "@cascet/core";
import { SETUP_EXAMPLES, type SetupForm, type ToolRow } from "./setup";

/** The form with one tool row changed. */
export function withTool(form: SetupForm, index: number, patch: Partial<ToolRow>): SetupForm {
  return { ...form, tools: form.tools.map((tool, i) => (i === index ? { ...tool, ...patch } : tool)) };
}

/** The form with one more tool row: no name yet, the example price. */
export function withNewTool(form: SetupForm): SetupForm {
  return { ...form, tools: [...form.tools, { name: "", price: SETUP_EXAMPLES.price, description: "" }] };
}

/** The form without one tool row. */
export function withoutTool(form: SetupForm, index: number): SetupForm {
  return { ...form, tools: form.tools.filter((_, i) => i !== index) };
}

/**
 * A tool's per-call price in raw token units, as the gateway converts it; null while the price, the rate
 * (readTokensPerUsd of lib/sell/setup.ts) or the token's decimals cannot be converted.
 */
export function toolPriceUnits(price: string, assetDecimals: string, tokensPerUsd: number | null): bigint | null {
  if (tokensPerUsd === null) return null;
  try {
    return usdPriceToTokenUnits(price.trim(), { decimals: Number(assetDecimals), tokensPerUsd });
  } catch {
    return null;
  }
}

/** The highest price of the tools in raw units (the per-call limit of the buyer link), or null when none converts. */
export function highestToolPrice(tools: readonly ToolRow[], priceOf: (price: string) => bigint | null): bigint | null {
  return tools.reduce<bigint | null>((highest, tool) => {
    const raw = priceOf(tool.price);
    return raw !== null && (highest === null || raw > highest) ? raw : highest;
  }, null);
}

/** The decimals the form shows amounts with: the field's whole number, and 9 until it holds one. */
export function amountDecimals(assetDecimals: string): number {
  return /^\d+$/.test(assetDecimals) ? Number(assetDecimals) : 9;
}
