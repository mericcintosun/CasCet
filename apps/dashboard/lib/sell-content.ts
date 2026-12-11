/**
 * The code values of /sell (app/[lang]/sell/page.tsx): its anchors, the command and the config it shows, the
 * gateway output it quotes and the measured facts it charts. The words live in lib/i18n/{en,tr}/sell.ts.
 * lib/sell-content.test.ts checks them: the config excerpt parses with the gateway's schema, the command pins the
 * CLI release, and the quoted output is the one that release prints.
 *
 * Every claim was checked on 2026-12-11 against the 0.1.1 packages (the v0.1.1 tag of packages/gateway,
 * packages/core and packages/cli); the comments say where.
 */
import { cliCommand } from "./connect-config";
import { GITHUB_URL } from "./site";

// ── Anchors ──────────────────────────────────────────────────────────────

/** The design partner offer. Other pages link to /sell#apply. */
export const APPLY_ID = "apply";
/** The do-it-yourself setup: /build answers 308 to /sell#do-it-yourself (next.config.mjs). */
export const DIY_ID = "do-it-yourself";
/** The three steps (Wrap, Price, Get paid). */
export const HOW_ID = "how-selling-works";
/** The questions; each answer also has its own anchor (sellFaqAnchor of lib/sell-page.ts). */
export const FAQ_ID = "faq";

// ── The example server ───────────────────────────────────────────────────

/** The name the do-it-yourself form suggests (build-wizard.tsx EXAMPLES.name), so every example is one server. */
export const EXAMPLE_SERVER_NAME = "my-paid-mcp";

/** Its three tools: one priced, one free, and one that is neither, so the gateway hides it. */
export const EXAMPLE_TOOLS = { priced: "search", free: "list_topics", hidden: "admin_reset" } as const;

/** The price of the priced tool, in US dollars. */
export const EXAMPLE_PRICE_USD = "0.02";

/** packages/core constants.ts DEFAULT_GATEWAY_PORT at v0.1.1 (lib/sell-content.test.ts compares them). */
export const GATEWAY_DEFAULT_PORT = 4402;

/** The command that runs the paid gateway, pinned to the CLI release the site supports. */
export const WRAP_COMMAND = cliCommand("wrap");

/**
 * Six lines of a cascet.config.json: one tool priced at $0.02 a call, one free tool. lib/sell-content.test.ts
 * parses them with @cascet/core's schema.
 */
export const PRICE_EXCERPT = [
  `"pricing": {`,
  `  "tools": {`,
  `    "${EXAMPLE_TOOLS.priced}": { "price": "$${EXAMPLE_PRICE_USD}" }`,
  `  },`,
  `  "freeTools": ["${EXAMPLE_TOOLS.free}"]`,
  `}`,
].join("\n");

/**
 * The first two lines `cascet wrap` prints for that config, in front of a server whose tools are EXAMPLE_TOOLS
 * (v0.1.1 packages/gateway/src/server.ts, startGateway: "listening on", then the priced, free and hidden tools).
 * Program output: shown in English on every page.
 */
export const WRAP_OUTPUT: readonly string[] = [
  `CasCet gateway "${EXAMPLE_SERVER_NAME}" listening on http://127.0.0.1:${GATEWAY_DEFAULT_PORT}/mcp ⛩️`,
  `    priced: ${EXAMPLE_TOOLS.priced} | free: ${EXAMPLE_TOOLS.free} | hidden (not priced, not in freeTools): 1`,
];

// ── Getting paid ─────────────────────────────────────────────────────────

/**
 * How long a paid call waits for its settlement: 27 settled local testnet receipts took 4.2 to 13.7 s, median
 * 11.0 s (internal review, 2026-12-11), rounded as the FAQ says them. server.ts executeThenSettle and
 * settleThenExecute answer only after the settlement.
 */
export const SETTLE_TIMES = { minSeconds: 4, maxSeconds: 14, medianSeconds: 11, payments: 27 } as const;

/** How many design partners the offer names: PARTNER_COUNT_TEXT ("three") of lib/site.ts, as a number. */
export const PARTNER_SEATS = 3;

/** The line of the 0.1.1 gateway that serves GET /receipts to anyone, with no login (the FAQ "Who sees my sales?"). */
export const GATEWAY_RECEIPTS_CODE_URL = `${GITHUB_URL}/blob/v0.1.1/packages/gateway/src/server.ts#L1176`;
