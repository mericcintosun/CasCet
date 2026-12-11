import type { GatewayPrices, ToolPrice } from "./gateway-prices";
import { CONNECT_PRESETS, NETWORK_LABELS, connectPresetHref, type CasperNetwork, type Gateway } from "./gateways";
import { MAINNET_PLANNED_TEXT } from "./site";
import { STATUS_GATEWAY_URL, STATUS_TTL_MS } from "./status";
import { LIVE_CHECKS_POLL_MS } from "./tools-status";

/**
 * Copy and formatting for /tools (Paid tools), kept out of the page so tests
 * can check it. Names, operators, tool descriptions and token labels come from
 * the registry (lib/gateways.ts); from a gateway the page shows only checked
 * prices (lib/gateway-prices.ts) and check results (lib/status.ts).
 */

/** The fixed wording of /tools. Owner-decision wording comes from lib/site.ts instead. */
export const TOOLS_COPY = {
  title: "Paid tools for AI agents",
  description:
    "Paid MCP tools your AI agent can use with CasCet: live prices and checks for each gateway, and a setup with your agent's spending limits filled in.",
  heading: "Paid tools your agent can use",
  lead:
    "MCP servers that accept CasCet payments, checked live when you open this page. Add one to your agent with its limits filled in, and change them before you copy.",
  addToAgent: "Add to my agent",
  getTestTokens: "Get test tokens",
  settleLatency: "A paid call takes a few seconds longer while the payment settles on Casper: 4 to 14 s in our testnet runs.",
  noTestnetGateway: "No testnet gateway is listed right now.",
  noMainnetGateway: "No mainnet gateway yet. Design partners' tools appear here once they take payments on mainnet.",
  sellHere: "Sell your tools here",
  liveChecks: "Live checks",
  checkYourself: "Check it yourself",
  checkYourselfLead: "The same requests from your own terminal.",
} as const;

/** "every minute", "every 30 seconds". */
function every(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return seconds === 60 ? "every minute" : `every ${seconds} seconds`;
}

/** The notes under the live checks: how often they run, that there is no history, and that nothing is paid. */
export function checksNotes(): string[] {
  return [
    `The checks run from this website at most ${every(STATUS_TTL_MS)}. This panel asks again ${every(LIVE_CHECKS_POLL_MS)} while it is open.`,
    "No history is kept: you see the state now, not yesterday.",
    "No check pays for a tool or runs one. The paywall check sends an unpaid call and expects it to be refused.",
  ];
}

/** The heading of a network's section: "Casper testnet · test tokens with no value", "Casper mainnet · planned for January 2027". */
export function networkHeading(network: CasperNetwork): string {
  if (network === "casper:casper-test") return `${NETWORK_LABELS[network]} · test tokens with no value`;
  // MAINNET_PLANNED_TEXT reads "Mainnet planned for …"; the label already says mainnet.
  return `${NETWORK_LABELS[network]} · ${MAINNET_PLANNED_TEXT.replace(/^mainnet\s+/i, "")}`;
}

/** The /connect link that sets up this gateway with its limits filled in, or null when no preset exists for it. */
export function presetHrefFor(gateway: Gateway): string | null {
  const preset = Object.values(CONNECT_PRESETS).find((p) => p.gatewayId === gateway.id);
  return preset ? connectPresetHref(preset.id) : null;
}

/** Whether /api/status checks this gateway, so its card can show the live badge and the live checks. */
export function hasLiveChecks(gateway: Gateway): boolean {
  return new URL(gateway.mcpUrl).origin === STATUS_GATEWAY_URL;
}

/** What the "Price per call" cell shows for one tool. */
export type PriceView =
  | { kind: "price"; usd: string | null; tokens: string[] }
  | { kind: "unavailable"; text: string };

/**
 * One tool's price: "$0.01" and each token amount ("5.85 WCSPR", "0.5 CX402"),
 * or why there is none. `pricesRead` is false when the gateway's prices could
 * not be read at all.
 */
export function priceView(price: ToolPrice | undefined, pricesRead: boolean): PriceView {
  if (!pricesRead || price === undefined) return { kind: "unavailable", text: "Price not available" };
  if (!price.listed) return { kind: "unavailable", text: "Not offered right now" };
  if (price.prices.length === 0) return { kind: "unavailable", text: "Price not available" };
  return {
    kind: "price",
    usd: price.usd === null ? null : `$${price.usd}`,
    tokens: price.prices.map((p) => `${p.amount} ${p.symbol}`),
  };
}

/** A price view as one line of text: "$0.01 · 5.85 WCSPR or 0.5 CX402". */
export function priceText(view: PriceView): string {
  if (view.kind === "unavailable") return view.text;
  const tokens = view.tokens.join(" or ");
  return view.usd === null ? tokens : `${view.usd} · ${tokens}`;
}

/** "A", "A or B", "A, B or C". */
function orList(items: readonly string[]): string {
  return items.length <= 2 ? items.join(" or ") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}

/** What the agent pays with on this gateway, by the registry's token names: "Paid in … or …: test tokens with no value." */
export function paymentNote(gateway: Gateway): string {
  const paidIn = `Paid in ${orList(gateway.assets.map((a) => a.label))}`;
  return gateway.network === "casper:casper-test" ? `${paidIn}: test tokens with no value.` : `${paidIn}.`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "2026-12-10T22:45:26.198Z" → "10 Dec 2026, 22:45 UTC". Always UTC, so the server render is the same for everyone. */
export function formatUtcDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** The line under the price table: where the prices come from and their date, or that they could not be read. */
export function pricesAsOfText(prices: GatewayPrices | null): string {
  if (prices === null) return "The gateway's prices could not be read just now. They show again once it answers.";
  return `Prices from the gateway's own list, as of ${formatUtcDateTime(prices.asOf)}.`;
}

export interface CheckCommand {
  /** What the command shows. */
  what: string;
  /** What its copy button copies, for screen readers: "Copy <label>". */
  label: string;
  code: string;
}

/**
 * The two "Check it yourself" commands for a registry gateway: its price list,
 * and an unpaid call to its first paid tool, which prints 402. Built from the
 * registry, so they work whatever the live checks found.
 */
export function checkCommands(gateway: Gateway): CheckCommand[] {
  const origin = new URL(gateway.discoveryUrl).origin;
  const first = gateway.tools[0];
  return [
    { what: "List the paid tools and their prices", label: "the price list command", code: `curl -s ${gateway.discoveryUrl}` },
    ...(first
      ? [
          {
            what: "Call a paid tool without paying: prints 402",
            label: "the unpaid call command",
            code: `curl -s -o /dev/null -w "%{http_code}\\n" -X POST ${origin}/tools/${encodeURIComponent(first.id)} -H "content-type: application/json" -d "{}"`,
          },
        ]
      : []),
  ];
}
