import type { GatewayPrices } from "./gateway-prices";
import { gatewaysOn, type CasperNetwork, type Gateway } from "./gateways";
import type { Lang } from "./i18n/config";
import type { ToolsDictionary } from "./i18n/en/tools";
import { format } from "./i18n/format";
import { CHECK_IDS, type CheckId } from "./status";
import { checkCommands, hasLiveChecks, presetHrefFor, priceState, type CheckCommandId, type PriceState } from "./tools-page";

/**
 * /tools in the page's language: the facts of lib/tools-page.ts and the registry, worded from the tools
 * dictionary. Server-side helpers that build plain, serializable views for the page's sections; the client
 * parts get these views as props. Commands are program text and stay as lib/ writes them.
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

/** One live check as the setup details list it: its plain name and meaning in the page's language. */
export interface CheckRowView {
  id: CheckId;
  label: string;
  meaning: string;
}

export function checkRows(ids: readonly CheckId[], t: ToolsDictionary): CheckRowView[] {
  return ids.map((id) => ({ id, label: t.setup.checks[id].label, meaning: t.setup.checks[id].meaning }));
}

/** One paid tool as the page lists it: a plain name, one plain line, the price of a call in dollars. */
export interface ToolRowView {
  /** The tool id the agent calls: the row's key. */
  id: string;
  /** The plain name, or the tool id when the dictionary has none (then show it as code). */
  name: string;
  nameIsId: boolean;
  description: string;
  /** True when the page shows the registry's English line (no translation yet): render it with lang="en". */
  descriptionInEnglish: boolean;
  state: PriceState;
  /** "$0.01" ("$0,01"); null without a dollar price. */
  usd: string | null;
  /** In place of a price: why there is none, in the page's language (null when priced). */
  stateText: string | null;
}

function stateText(state: PriceState, hasUsd: boolean, t: ToolsDictionary): string | null {
  if (state === "notOffered") return t.card.notOffered;
  return state === "priced" && hasUsd ? null : t.card.unavailable;
}

/** A dollar amount the page can show as it is: "0.01", "2". */
const PLAIN_DECIMAL = /^\d{1,15}(\.\d{1,12})?$/;

/** The rows of a gateway's tool list, in registry order. */
export function toolRows(gateway: Gateway, prices: GatewayPrices | null, t: ToolsDictionary, lang: Lang): ToolRowView[] {
  return gateway.tools.map((tool) => {
    const price = prices?.tools.find((p) => p.toolId === tool.id);
    const state = priceState(price, prices !== null);
    const usd = state === "priced" && price?.usd && PLAIN_DECIMAL.test(price.usd) ? `$${localAmount(price.usd, lang)}` : null;
    const name = Object.hasOwn(t.toolNames, tool.id) ? t.toolNames[tool.id] : null;
    const description = Object.hasOwn(t.toolDescriptions, tool.id) ? t.toolDescriptions[tool.id] : null;
    return {
      id: tool.id,
      name: name ?? tool.id,
      nameIsId: name === null,
      description: description ?? tool.description,
      descriptionInEnglish: description === null,
      state,
      usd,
      stateText: stateText(state, usd !== null, t),
    };
  });
}

/** A "Try it from a terminal" request, worded for the page. */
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
  /** Registry id: also the card's id, so /tools#public-test-gateway scrolls to it. */
  id: string;
  name: string;
  runBy: string;
  testnet: boolean;
  mcpUrl: string;
  rows: ToolRowView[];
  /** Why no price shows (the gateway's prices could not be read), or null. */
  unread: string | null;
  /** The /connect link with this gateway filled in, or null. */
  presetHref: string | null;
  /** Whether /api/status checks this gateway (its live status and the checks in the setup details). */
  live: boolean;
  commands: CommandView[];
}

export function gatewayView(gateway: Gateway, prices: GatewayPrices | null, t: ToolsDictionary, lang: Lang): GatewayView {
  return {
    id: gateway.id,
    name: gatewayName(gateway, t),
    runBy: format(t.card.runBy, { operator: gateway.operator, network: networkName(gateway.network, t) }),
    testnet: gateway.network === "casper:casper-test",
    mcpUrl: gateway.mcpUrl,
    rows: toolRows(gateway, prices, t, lang),
    unread: prices === null ? t.card.unread : null,
    presetHref: presetHrefFor(gateway),
    live: hasLiveChecks(gateway),
    commands: checkCommands(gateway).map((command) => ({
      ...command,
      tab: t.setup[command.id].tab,
      copyLabel: t.setup[command.id].copyLabel,
      comment: t.setup[command.id].comment,
    })),
  };
}

export interface ToolsPageView {
  /** One view per listed gateway on each network, in registry order. */
  testnet: GatewayView[];
  mainnet: GatewayView[];
  /** The gateway /api/status checks (header status, the checks in its setup details), or null. */
  live: GatewayView | null;
  /** The live checks, worded for the page. */
  checks: CheckRowView[];
}

/** Everything /tools shows, from the registry and each gateway's prices (null when they could not be read). */
export function toolsPageView(t: ToolsDictionary, lang: Lang, pricesOf: (gatewayId: string) => GatewayPrices | null): ToolsPageView {
  const view = (gateway: Gateway) => gatewayView(gateway, pricesOf(gateway.id), t, lang);
  const testnet = gatewaysOn("casper:casper-test").map(view);
  const mainnet = gatewaysOn("casper:casper").map(view);
  const live = [...testnet, ...mainnet].find((gateway) => gateway.live) ?? null;
  return { testnet, mainnet, live, checks: checkRows(CHECK_IDS, t) };
}
