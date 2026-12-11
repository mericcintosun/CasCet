import { shellQuote } from "./connect-config";
import type { ToolPrice } from "./gateway-prices";
import { CONNECT_PRESETS, connectPresetHref, type Gateway } from "./gateways";
import { STATUS_GATEWAY_URL } from "./status";

/**
 * Facts and program text of /tools (Paid tools), kept out of the page so tests can check them. Every word a
 * visitor reads comes from lib/i18n/{en,tr}/tools.ts (lib/tools-view.ts puts the two together). Names,
 * operators, tool descriptions and token labels come from the registry (lib/gateways.ts); from a gateway the
 * page shows only checked prices (lib/gateway-prices.ts) and check results (lib/status.ts).
 */

/**
 * How long a paid call waits for its payment to settle on Casper, in whole seconds: 27 settled testnet
 * payments took 4.2 to 13.7 s, median 11.0 s (internal review, 2026-12-11; lib/sell-content.ts says the same).
 */
export const SETTLE_SECONDS = { min: 4, max: 14 } as const;

/** The /connect link that sets up this gateway with its limits filled in, or null when no preset exists for it. */
export function presetHrefFor(gateway: Gateway): string | null {
  const preset = Object.values(CONNECT_PRESETS).find((p) => p.gatewayId === gateway.id);
  return preset ? connectPresetHref(preset.id) : null;
}

/** Whether /api/status checks this gateway, so the page can show its live status and checks. */
export function hasLiveChecks(gateway: Gateway): boolean {
  return new URL(gateway.mcpUrl).origin === STATUS_GATEWAY_URL;
}

/**
 * Whether one tool has a price to show: "unread" when the gateway's prices could not be read at all,
 * "notOffered" when the gateway does not list the tool right now, "noPrice" when it lists it with no
 * price in a registry token.
 */
export type PriceState = "priced" | "unread" | "notOffered" | "noPrice";

export function priceState(price: ToolPrice | undefined, pricesRead: boolean): PriceState {
  if (!pricesRead || price === undefined) return "unread";
  if (!price.listed) return "notOffered";
  return price.prices.length === 0 ? "noPrice" : "priced";
}

/** The two "Check it yourself" requests: the price list, and an unpaid call to a paid tool (prints 402). */
export type CheckCommandId = "list" | "unpaid";

export interface CheckCommand {
  id: CheckCommandId;
  /** The shell command on one line, as the copy button copies it. Never translated. */
  code: string;
  /** The same command as the page's terminal shows it: long ones broken into lines ending in " \" (runs as is). */
  lines: string[];
  /**
   * What it prints when the gateway works, line by line, as the page's terminal shows it: nothing for the
   * price list (a JSON document the terminal does not reproduce), the status code for the unpaid call.
   */
  output: string[];
}

/** The status an unpaid call to a paid tool gets: HTTP 402 Payment Required (the paywall check expects it). */
export const PAYMENT_REQUIRED_STATUS = 402;

/** A command from groups of shell words: one line to copy, and one line per group joined by "\" continuations. */
function shellCommand(id: CheckCommandId, groups: readonly string[], output: string[]): CheckCommand {
  const last = groups.length - 1;
  return { id, code: groups.join(" "), lines: groups.map((group, i) => (i < last ? `${group} \\` : group)), output };
}

/**
 * The "Check it yourself" commands for a registry gateway: its price list, and an unpaid call to its first
 * paid tool, which prints 402. Built from the registry, so they work whatever the live checks found.
 */
export function checkCommands(gateway: Gateway): CheckCommand[] {
  const origin = new URL(gateway.discoveryUrl).origin;
  const first = gateway.tools[0];
  // Shell-quoted, so a URL with & or ? still reaches curl whole (a plain URL stays bare).
  return [
    shellCommand("list", [`curl -s ${shellQuote(gateway.discoveryUrl)}`], []),
    ...(first
      ? [
          shellCommand(
            "unpaid",
            [
              `curl -s -o /dev/null -w "%{http_code}\\n"`,
              `-X POST ${shellQuote(`${origin}${toolRoute(first.id)}`)}`,
              `-H "content-type: application/json" -d "{}"`,
            ],
            [String(PAYMENT_REQUIRED_STATUS)],
          ),
        ]
      : []),
  ];
}

/** The anchor of the live checks on /tools (the header's "See each check", the command palette). */
export const LIVE_CHECKS_ANCHOR = "live-checks";
/** The anchor of "Check it yourself" on /tools. */
export const CHECK_YOURSELF_ANCHOR = "check-yourself";

/** The gateway route of a paid tool, the resource its 402 names: "/tools/get_cspr_market_data". */
export function toolRoute(toolId: string): string {
  return `/tools/${encodeURIComponent(toolId)}`;
}
