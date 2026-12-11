import { formatUtcDateTime } from "./format-date";
import type { GatewayPrices } from "./gateway-prices";
import { gatewaysOn, getGateway, type CasperNetwork, type Gateway, type GatewayAsset } from "./gateways";
import type { Lang } from "./i18n/config";
import type { ToolsDictionary } from "./i18n/en/tools";
import { format } from "./i18n/format";
import { CHECK_IDS, CHECK_INFO, FEE_PAYER_DOWN_MOTES, FEE_PAYER_UP_MOTES, STATUS_TTL_MS, formatCspr, type CheckId } from "./status";
import { tickerValue, type TickerValue } from "./tools-amounts";
import { SETTLE_SECONDS, checkCommands, hasLiveChecks, presetHrefFor, priceState, toolRoute, type CheckCommandId, type PriceState } from "./tools-page";
import { LIVE_CHECKS_POLL_MS } from "./tools-status";
import { shortHex } from "./utils";
export { checksSummaryText } from "./tools-checks-view";
export { splitRaw, tickerValue, type TickerValue } from "./tools-amounts";

/**
 * /tools in the page's language: the facts of lib/tools-page.ts and the registry, worded from the tools
 * dictionary. Server-side helpers that build plain, serializable views for the page's sections; the client
 * parts get these views as props. Commands, routes, raw amounts and check requests are program text and stay
 * as lib/ writes them.
 */

/** The gateway's name in the page's language, or the registry's name when the dictionary has none. */
export function gatewayName(gateway: Gateway, t: ToolsDictionary): string {
  return Object.hasOwn(t.gatewayNames, gateway.id) ? t.gatewayNames[gateway.id] : gateway.name;
}

/** "5.85" → "5,85" on Turkish pages (decimal comma); unchanged in English. */
export function localAmount(amount: string, lang: Lang): string {
  return lang === "tr" ? amount.replace(/(\d)\.(\d)/g, "$1,$2") : amount;
}

/** The network's name on this page. */
export function networkName(network: CasperNetwork, t: ToolsDictionary): string {
  return network === "casper:casper-test" ? t.networks.testnet : t.networks.mainnet;
}

/**
 * The heading of a network's section: "Casper testnet <em>· test tokens with no value</em>" (render it with
 * rich()), "Casper mainnet · not live yet".
 */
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

/** The notes under the live checks: how often they run, that no history is kept, that nothing is paid. */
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

// ── The gateway instrument ───────────────────────────────────────────────

/** One token price of a tool: the whole-token amount, and the raw units its 402 asks for. */
export interface TokenPriceView {
  symbol: string;
  /** "5.85" ("5,85" in Turkish). */
  amount: string;
  ticker: TickerValue;
  /** The amount in raw units, as the 402 writes it: "5850000000". */
  raw: string;
  decimals: number;
}

export interface ToolRowView {
  /** The MCP tool name (code). */
  id: string;
  description: string;
  /** True when the page shows the registry's English line (no translation yet): render it with lang="en". */
  descriptionInEnglish: boolean;
  /** The request its 402 answers, program text: "POST /tools/get_cspr_market_data". */
  request: string;
  state: PriceState;
  /** Why there is no price, in the page's language; null when priced. */
  stateText: string | null;
  /** "$0.01" ("$0,01"); null without a USD price. */
  usd: { text: string; ticker: TickerValue } | null;
  /** One entry per gateway token, in the registry's order: null when the tool has no price in that token. */
  prices: (TokenPriceView | null)[];
  /** All of it on one line, for narrow screens: "$0.01 · 5.85 WCSPR or 0.5 CX402" (see priceLine). */
  line: string;
}

/** How an agent calls a paid tool on a gateway: the method of its tool routes. */
export const TOOL_METHOD = "POST";

function stateText(state: PriceState, t: ToolsDictionary): string | null {
  if (state === "priced") return null;
  return state === "notOffered" ? t.card.notOffered : t.card.unavailable;
}

/** The rows of a gateway's price table, in registry order. */
export function toolRows(gateway: Gateway, prices: GatewayPrices | null, t: ToolsDictionary, lang: Lang): ToolRowView[] {
  return gateway.tools.map((tool) => {
    const price = prices?.tools.find((p) => p.toolId === tool.id);
    const read = priceState(price, prices !== null);
    const description = toolDescription(tool.id, t);
    const usdTicker = read === "priced" && price?.usd ? tickerValue(price.usd) : null;
    const usd = usdTicker && price?.usd ? { text: `$${localAmount(price.usd, lang)}`, ticker: usdTicker } : null;
    const tokenPrices = gateway.assets.map((asset): TokenPriceView | null => {
      const found = read === "priced" ? price?.prices.find((p) => p.asset === asset.hash) : undefined;
      const ticker = found ? tickerValue(found.amount) : null;
      if (!found || !ticker) return null;
      return { symbol: found.symbol, amount: localAmount(found.amount, lang), ticker, raw: found.amountRaw, decimals: found.decimals };
    });
    // A price the page cannot show as a number (no token amount it can read) counts as no price.
    const state: PriceState = read === "priced" && tokenPrices.every((p) => p === null) ? "noPrice" : read;
    const row: Omit<ToolRowView, "line"> = {
      id: tool.id,
      description: description ?? tool.description,
      descriptionInEnglish: description === null,
      request: `${TOOL_METHOD} ${toolRoute(tool.id)}`,
      state,
      stateText: stateText(state, t),
      usd: state === "priced" ? usd : null,
      prices: state === "priced" ? tokenPrices : tokenPrices.map(() => null),
    };
    return { ...row, line: priceLine(row, t) };
  });
}

/** A tool's prices as one line: "$0.01 · 5.85 WCSPR or 0.5 CX402" ("$0,01 · 5,85 WCSPR veya 0,5 CX402"), or why there is none. */
export function priceLine(row: Pick<ToolRowView, "stateText" | "usd" | "prices">, t: ToolsDictionary): string {
  if (row.stateText !== null) return row.stateText;
  const tokens = row.prices.flatMap((p) => (p ? [`${p.amount} ${p.symbol}`] : [])).join(` ${t.card.or} `);
  const parts = [row.usd?.text ?? "", tokens].filter((part) => part !== "");
  return parts.length === 0 ? t.card.unavailable : parts.join(" · ");
}

/** A token of the gateway as the facts strip shows it. */
export interface TokenView {
  symbol: string;
  /** "Wrapped CSPR (official, testnet)". */
  name: string;
  /** The official Wrapped CSPR: the glossary explains it. */
  official: boolean;
}

/** A "Check it yourself" request, worded for the page. */
export interface CommandView {
  id: CheckCommandId;
  /** The shell command on one line, to copy (program text). */
  code: string;
  /** The same command as the terminal shows it, long ones over several "\"-continued lines. */
  lines: string[];
  /** What it prints (program text), line by line. */
  output: string[];
  /** The tab's label, also the terminal's title. */
  tab: string;
  /** What its copy button copies, for "Copy {what}". */
  copyLabel: string;
  /** The translated "#" line the terminal prints after the command's output. */
  comment: string;
}

/** Everything the page shows about one registry gateway. */
export interface GatewayView {
  /** Registry id: also the instrument's id, so /tools#public-test-gateway scrolls to it. */
  id: string;
  name: string;
  runBy: string;
  network: CasperNetwork;
  networkName: string;
  testnet: boolean;
  mcpUrl: string;
  /** The seller's account every payment goes to ("00" + 64 hex), and a short form for the page. */
  payTo: string;
  payToShort: string;
  tokens: TokenView[];
  /** "4–14 s" ("4–14 sn"). */
  settle: string;
  rows: ToolRowView[];
  paymentNote: string;
  asOf: string;
  /** The /connect link with this gateway filled in, or null. */
  presetHref: string | null;
  /** Whether /api/status checks this gateway (its live status, health strip and "Check it yourself"). */
  live: boolean;
  commands: CommandView[];
}

/** The "#" line after the price list: what one raw amount means, from the first live price, or a plain line. */
function listComment(rows: readonly ToolRowView[], t: ToolsDictionary): string {
  const first = rows.flatMap((row) => row.prices).find((p) => p !== null);
  return first ? format(t.checkYourself.list.comment, { raw: first.raw, amount: first.amount, symbol: first.symbol }) : t.checkYourself.list.commentPlain;
}

export function gatewayView(gateway: Gateway, prices: GatewayPrices | null, t: ToolsDictionary, lang: Lang): GatewayView {
  const rows = toolRows(gateway, prices, t, lang);
  const network = networkName(gateway.network, t);
  return {
    id: gateway.id,
    name: gatewayName(gateway, t),
    runBy: format(t.card.runBy, { operator: gateway.operator, network }),
    network: gateway.network,
    networkName: network,
    testnet: gateway.network === "casper:casper-test",
    mcpUrl: gateway.mcpUrl,
    payTo: gateway.payTo,
    payToShort: shortHex(gateway.payTo, 8, 6),
    tokens: gateway.assets.map((asset) => ({ symbol: asset.symbol, name: tokenName(asset, gateway.network, t), official: asset.issuer === "official" })),
    settle: format(t.card.facts.settleValue, { min: SETTLE_SECONDS.min, max: SETTLE_SECONDS.max }),
    rows,
    paymentNote: paymentNoteText(gateway, t),
    asOf: asOfText(prices, t, lang),
    presetHref: presetHrefFor(gateway),
    live: hasLiveChecks(gateway),
    commands: checkCommands(gateway).map((command) => {
      const words = t.checkYourself[command.id];
      return {
        ...command,
        tab: words.tab,
        copyLabel: words.copyLabel,
        comment: command.id === "list" ? listComment(rows, t) : t.checkYourself.unpaid.comment,
      };
    }),
  };
}

// ── The whole page ───────────────────────────────────────────────────────

export interface ToolsPageView {
  /** One view per listed gateway on each network, in registry order. */
  testnet: GatewayView[];
  mainnet: GatewayView[];
  /** The gateway /api/status checks (header panel, health strip, "Check it yourself"), or null. */
  live: GatewayView | null;
  /** The five checks of the live gateway, worded for the page (empty without one). */
  checks: CheckRowView[];
  /** The notes under the checks. */
  checksNotes: string[];
}

/** Everything /tools shows, from the registry and each gateway's prices (null when they could not be read). */
export function toolsPageView(t: ToolsDictionary, lang: Lang, pricesOf: (gatewayId: string) => GatewayPrices | null): ToolsPageView {
  const view = (gateway: Gateway) => gatewayView(gateway, pricesOf(gateway.id), t, lang);
  const testnet = gatewaysOn("casper:casper-test").map(view);
  const mainnet = gatewaysOn("casper:casper").map(view);
  const live = [...testnet, ...mainnet].find((gateway) => gateway.live) ?? null;
  const liveGateway = live ? getGateway(live.id) : undefined;
  const checks = liveGateway
    ? checkRows(CHECK_IDS, t, CHECK_INFO, {
        facilitator: liveGateway.feePayer.facilitator,
        upCspr: localAmount(formatCspr(FEE_PAYER_UP_MOTES), lang),
        downCspr: localAmount(formatCspr(FEE_PAYER_DOWN_MOTES), lang),
      })
    : [];
  return { testnet, mainnet, live, checks, checksNotes: checksNotesText(t.checks.notes, STATUS_TTL_MS, LIVE_CHECKS_POLL_MS) };
}
