/**
 * The price suffix: the "[PAID …]" note a CasCet gateway appends to the
 * description of every priced tool. CasCet buyers leave it out of the digests
 * they pin tool definitions with, so a price change is not taken for a changed
 * tool, while every other change still is. Both sides use this module, so what
 * the gateway writes is exactly what buyers strip.
 *
 * Grammar:
 *
 *   suffix  = "[PAID: " price " per call via x402/Casper" [ ". Pay with cascet connect: " helpUrl ] "]"
 *   price   = "$" 1*DIGIT [ "." 1*DIGIT ]                  ; a tool price, as the config's `price`
 *   helpUrl = "https://" host [ ":" 1*5DIGIT ] *( "/" *pchar )
 *   host    = label *( "." label )                        ; label = 1*( "a"-"z" / DIGIT / "-" )
 *   pchar   = ALPHA / DIGIT / "." / "_" / "~" / "-"
 *
 * The help URL is at most {@link MAX_BUYER_HELP_URL_LENGTH} characters. Gateways
 * before 0.1.2 write the suffix without it.
 *
 * The gateway appends the suffix after one space, or alone when the tool has
 * no description. Buyers strip it only when it is grammar-valid, ends the
 * description, and either starts it or follows a space (that one space goes
 * with it). Anything else stays in the digest: a suffix elsewhere in the text,
 * a second suffix, or one that is not exactly this grammar.
 *
 * Every pattern here runs in linear time, so a hostile description cannot
 * stall a buyer.
 */

/** Where an unpaid caller learns to pay when the gateway config sets no `buyerHelpUrl`. */
export const DEFAULT_BUYER_HELP_URL = "https://cascet.vercel.app/connect";

/** The longest `buyerHelpUrl` the grammar allows, in characters. */
export const MAX_BUYER_HELP_URL_LENGTH = 200;

/** A USD price string such as "$0.001": the price of the config and of the suffix. */
export const USD_PRICE_PATTERN = /^\$\d+(?:\.\d+)?$/;

const SUFFIX_START = "[PAID: ";
const PRICE_TEXT = String.raw`\$\d+(?:\.\d+)?`;
const HELP_URL_TEXT = String.raw`https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d{1,5})?(?:\/[A-Za-z0-9._~-]*)*`;
const HELP_URL = new RegExp(`^${HELP_URL_TEXT}$`);
const SUFFIX = new RegExp(String.raw`^\[PAID: ${PRICE_TEXT} per call via x402\/Casper(?:\. Pay with cascet connect: (${HELP_URL_TEXT}))?\]$`);

/** Whether `value` is a USD price string ("$0.01"), as the config and the suffix spell it. */
export function isUsdPrice(value: string): boolean {
  return USD_PRICE_PATTERN.test(value);
}

/**
 * Whether `value` can be a gateway's `buyerHelpUrl`: an https URL with a
 * lower-case host, an optional port and a plain path, no query or fragment,
 * at most {@link MAX_BUYER_HELP_URL_LENGTH} characters.
 */
export function isBuyerHelpUrl(value: string): boolean {
  if (value.length > MAX_BUYER_HELP_URL_LENGTH || !HELP_URL.test(value)) return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false; // e.g. a port above 65535
  }
}

/**
 * The suffix for a tool priced at `price`, naming `buyerHelpUrl` when given.
 * Throws when either one is outside the grammar: a suffix buyers could not
 * strip would make every price change quarantine the tool.
 */
export function priceSuffix(price: string, buyerHelpUrl?: string): string {
  if (!isUsdPrice(price)) throw new Error(`price must look like "$0.01"; got ${JSON.stringify(price.slice(0, 40))}`);
  if (buyerHelpUrl !== undefined && !isBuyerHelpUrl(buyerHelpUrl)) {
    throw new Error(
      `buyerHelpUrl must be an https URL with a lower-case host and a plain path; got ${JSON.stringify(buyerHelpUrl.slice(0, 80))}`,
    );
  }
  const help = buyerHelpUrl === undefined ? "" : `. Pay with cascet connect: ${buyerHelpUrl}`;
  return `[PAID: ${price} per call via x402/Casper${help}]`;
}

/** A priced tool's description as the gateway lists it: the upstream's description, one space, then the suffix. */
export function withPriceSuffix(description: string | undefined, price: string, buyerHelpUrl?: string): string {
  return `${description ?? ""} ${priceSuffix(price, buyerHelpUrl)}`.trim();
}

/**
 * `description` without the price suffix at its very end (and the one space
 * before it), or unchanged when it does not end with a grammar-valid suffix.
 * Strips at most one suffix.
 */
export function stripPriceSuffix(description: string): string {
  // The grammar has no "[" after its first character, so only the last "[PAID: " can start it.
  const start = description.lastIndexOf(SUFFIX_START);
  if (start === -1) return description;
  const match = SUFFIX.exec(description.slice(start));
  if (!match) return description;
  const helpUrl = match[1];
  if (helpUrl !== undefined && helpUrl.length > MAX_BUYER_HELP_URL_LENGTH) return description;
  if (start === 0) return "";
  if (description[start - 1] !== " ") return description;
  return description.slice(0, start - 1);
}

/** The error message of an unpaid call to a priced tool (HTTP 402): how to pay, and where to set it up. */
export function paymentRequiredMessage(buyerHelpUrl: string): string {
  return `Payment required: pay per call with cascet connect. Setup: ${buyerHelpUrl}`;
}
