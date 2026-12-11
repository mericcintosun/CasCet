import { formatUtcDateTime } from "./format-date";
import type { GatewayPrices, ToolPrice } from "./gateway-prices";
import type { CasperNetwork, Gateway, GatewayAsset } from "./gateways";
import type { Lang } from "./i18n/config";
import type { ToolsDictionary } from "./i18n/en/tools";
import { format } from "./i18n/format";
import type { CheckId } from "./status";
import { priceView } from "./tools-page";
export { checksSummaryText } from "./tools-checks-view";

/**
 * /tools in the page's language: the wording of lib/tools-page.ts and lib/tools-status.ts, read from the
 * tools dictionary instead of English constants. Server-side helpers; the client "Live checks" panel uses
 * lib/tools-checks-view.ts, which keeps server code out of the browser bundle. Commands, check requests and
 * API details are program text and stay as lib/ writes them.
 */

/** The gateway's name in the page's language, or the registry's name when the dictionary has none. */
export function gatewayName(gateway: Gateway, t: ToolsDictionary): string {
  return Object.hasOwn(t.gatewayNames, gateway.id) ? t.gatewayNames[gateway.id] : gateway.name;
}

/** "5.85" → "5,85" on Turkish pages (decimal comma); unchanged in English. */
export function localAmount(amount: string, lang: Lang): string {
  return lang === "tr" ? amount.replace(/(\d)\.(\d)/g, "$1,$2") : amount;
}

/** A price cell in the page's language: "$0.01" and "5.85 WCSPR" (Turkish: "$0,01", "5,85 WCSPR"), or why there is none. */
export type LocalPrice = { kind: "price"; usd: string | null; tokens: string[] } | { kind: "unavailable"; text: string };

export function localPrice(price: ToolPrice | undefined, pricesRead: boolean, card: ToolsDictionary["card"], lang: Lang): LocalPrice {
  const view = priceView(price, pricesRead);
  if (view.kind === "unavailable") return { kind: "unavailable", text: pricesRead && price && !price.listed ? card.notOffered : card.unavailable };
  return {
    kind: "price",
    usd: view.usd === null ? null : localAmount(view.usd, lang),
    tokens: view.tokens.map((token) => localAmount(token, lang)),
  };
}

/** A price as one line: "$0.01 · 5.85 WCSPR or 0.5 CX402" ("$0,01 · 5,85 WCSPR veya 0,5 CX402"). */
export function localPriceText(price: LocalPrice, card: ToolsDictionary["card"]): string {
  if (price.kind === "unavailable") return price.text;
  const tokens = price.tokens.join(` ${card.or} `);
  return price.usd === null ? tokens : `${price.usd} · ${tokens}`;
}

/** The network's name on this page. */
export function networkName(network: CasperNetwork, t: ToolsDictionary): string {
  return network === "casper:casper-test" ? t.networks.testnet : t.networks.mainnet;
}

/** The heading of a network's section: "Casper testnet · test tokens with no value". */
export function networkHeadingText(network: CasperNetwork, t: ToolsDictionary): string {
  const template = network === "casper:casper-test" ? t.testnet.heading : t.mainnet.heading;
  return format(template, { network: networkName(network, t) });
}

/** A registry token's name on this page: only the official token is ever called Wrapped CSPR. */
export function tokenName(asset: GatewayAsset, network: CasperNetwork, t: ToolsDictionary): string {
  if (asset.issuer === "cascet-test") return t.tokens.cx402;
  return network === "casper:casper-test" ? t.tokens.wcsprTestnet : t.tokens.wcsprMainnet;
}

/** "A", "A or B", "A, B or C" with the page's "or". */
function orList(items: readonly string[], or: string): string {
  return items.length <= 2 ? items.join(` ${or} `) : `${items.slice(0, -1).join(", ")} ${or} ${items.at(-1)}`;
}

/** "Paid in … or …: test tokens with no value." */
export function paymentNoteText(gateway: Gateway, t: ToolsDictionary): string {
  const tokens = orList(
    gateway.assets.map((asset) => tokenName(asset, gateway.network, t)),
    t.card.or,
  );
  return format(gateway.network === "casper:casper-test" ? t.card.paymentNoteTestnet : t.card.paymentNote, { tokens });
}

/** Where the prices come from and their date, or that they could not be read. */
export function asOfText(prices: GatewayPrices | null, t: ToolsDictionary, lang: Lang): string {
  if (prices === null) return t.card.unread;
  const date = formatUtcDateTime(prices.asOf, lang);
  return date === null ? t.card.asOfNoDate : format(t.card.asOf, { date });
}

/** The registry tool's description in the page's language, or null (then the page shows the registry's English). */
export function toolDescription(toolId: string, t: ToolsDictionary): string | null {
  return Object.hasOwn(t.toolDescriptions, toolId) ? t.toolDescriptions[toolId] : null;
}

/** "every minute", "every 30 seconds" ("dakikada bir", "30 saniyede bir"). */
export function everyText(ms: number, notes: ToolsDictionary["checks"]["notes"]): string {
  const seconds = Math.round(ms / 1000);
  return seconds === 60 ? notes.everyMinute : format(notes.everySeconds, { seconds });
}

/** The notes under the live checks. */
export function checksNotesText(notes: ToolsDictionary["checks"]["notes"], ttlMs: number, pollMs: number): string[] {
  return [format(notes.timing, { ttl: everyText(ttlMs, notes), poll: everyText(pollMs, notes) }), notes.noHistory, notes.noPayment];
}

/** One check as the page shows it: its name and meaning in the page's language, its request as program text. */
export interface CheckRowView {
  id: CheckId;
  label: string;
  meaning: string;
  request: string;
}

/** The facilitator names lib/gateways.ts uses, mapped to their dictionary key. */
const FACILITATOR_KEYS: Record<string, keyof ToolsDictionary["checks"]["facilitators"]> = {
  "CasCet's self-hosted facilitator": "selfHosted",
};

export function checkRows(
  ids: readonly CheckId[],
  t: ToolsDictionary,
  info: Readonly<Record<CheckId, { request: string }>>,
  feePayer: { facilitator: string; upCspr: string; downCspr: string },
): CheckRowView[] {
  const key = FACILITATOR_KEYS[feePayer.facilitator];
  const facilitator = key ? t.checks.facilitators[key] : feePayer.facilitator;
  return ids.map((id) => {
    const item = t.checks.items[id];
    const meaning =
      id === "feePayer" ? format(item.meaning, { up: feePayer.upCspr, down: feePayer.downCspr, facilitator }) : item.meaning;
    return { id, label: item.label, meaning, request: info[id].request };
  });
}
