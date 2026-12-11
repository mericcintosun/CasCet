import {
  approxUsd,
  knownToken,
  type AmountResult,
  type ConnectNetwork,
  type ConnectWarning,
  type GatewayQuote,
  type KnownToken,
  type PrefillField,
} from "./connect-config";
import { TOKEN_LABELS, type CasperNetwork } from "./gateways";
import type { Lang } from "./i18n/config";
import type { ConnectDictionary } from "./i18n/en/connect";
import { format } from "./i18n/format";
import type { LimitCoverage } from "./limit-coverage";

/**
 * The /connect setup's words in the page's language. lib/connect-config.ts computes the facts (and keeps a
 * developer wording its tests pin); this module turns those facts into the dictionary's plain sentences, so the
 * client setup gets one dictionary slice as a prop and no English from lib/ reaches a Turkish page. Pure functions.
 */
export type ConnectText = ConnectDictionary;

/** A number for prose: a decimal comma in Turkish ("5,85"), as typed in English ("5.85"). */
export function localNumber(value: string, lang: Lang): string {
  return lang === "tr" ? value.replace(/(\d)\.(\d)/g, "$1,$2") : value;
}

/** "a", "a and b", "a, b and c" in the page's language. */
export function joinList(items: readonly string[], t: ConnectText): string {
  if (items.length <= 1) return items[0] ?? "";
  return format(t.list.and, { a: items.slice(0, -1).join(", "), b: items.at(-1)! });
}

/** The site's name of a network, in the page's language. */
export function networkName(network: CasperNetwork | ConnectNetwork, t: ConnectText): string {
  return network === "casper:casper" || network === "mainnet" ? t.names.mainnet : t.names.testnet;
}

/** A registry label (TOKEN_LABELS) in the page's language; any other label as it is. */
export function tokenLabel(label: string, t: ConnectText): string {
  if (label === TOKEN_LABELS.wcsprTestnet) return t.names.wcsprTestnet;
  if (label === TOKEN_LABELS.wcsprMainnet) return t.names.wcsprMainnet;
  if (label === TOKEN_LABELS.cx402) return t.names.cx402;
  return label;
}

export const knownTokenLabel = (known: KnownToken | null, t: ConnectText): string =>
  known ? tokenLabel(known.label, t) : t.limits.tokens.unlisted;

/** The words under an amount field for a tokensToRaw() error ("required" is shown by the form as missing). */
export function amountErrorText(result: AmountResult, t: ConnectText): string | null {
  if (result.ok) return null;
  const e = t.limits.amountErrors;
  const error = result.error;
  if (error === "required") return t.errors.required;
  if (error === "token decimals must be 0-18") return e.decimalsRange;
  if (error === "enter a positive number such as 0.5") return e.notNumber;
  if (error === "must be greater than zero") return e.notPositive;
  if (error === "too large") return e.tooLarge;
  const many = /^this token has (\d+) decimals/.exec(error);
  if (many) return format(e.tooManyDecimals, { decimals: many[1]! });
  return error;
}

/** One connectWarnings() entry in the page's plain words. */
export function warningText(w: ConnectWarning, t: ConnectText, defaultPins: string): string {
  const which = () =>
    joinList(
      (w.params?.missing ?? "")
        .split(",")
        .filter(Boolean)
        .map((m) => (m === "perCall" ? t.warnings.which.perCall : t.warnings.which.session)),
      t,
    );
  switch (w.code) {
    case "noLimit":
    case "noLimitOptedOut":
      return format(t.warnings[w.code], { which: which() });
    case "pinPathRelative":
      return format(t.warnings.pinPathRelative, { default: defaultPins });
    case "jsonKeyPath":
      // Shown in the setup box itself (box.jsonKey), never in the list of notes.
      return t.box.jsonKey.title;
    default:
      return t.warnings[w.code];
  }
}

/**
 * "about $0.02" for an amount of the one allowed token, at the listed gateway's rate, or null: only the official
 * token has a dollar value (CasCet's test token has none), and only a listed gateway publishes its rate.
 */
export function usdText(quote: GatewayQuote | null, allowedAssets: readonly string[], raw: string | null, t: ConnectText, lang: Lang): string | null {
  if (!quote || !raw || allowedAssets.length !== 1) return null;
  const token = quote.tokens.find((x) => x.asset === allowedAssets[0]);
  if (!token?.perUsd || knownToken(token.asset)?.issuer !== "official") return null;
  const usd = approxUsd(raw, token.decimals, token.perUsd);
  return usd ? format(t.limits.usd, { usd: localNumber(usd, lang) }) : null;
}

/** The one line under the amounts: how many of the listed gateway's tools one call may pay for. */
export function coverageText(coverage: LimitCoverage, t: ConnectText): { kind: "none" | "some" | "all"; text: string } {
  const total = coverage.tools.length;
  const pass = coverage.passCount;
  const kind = pass === 0 ? "none" : pass === total ? "all" : "some";
  return { kind, text: format(t.limits.coverage[kind], { pass, total }) };
}

/** The prefilled fields a link set, named in the page's language (readConnectPrefill's appliedFields). */
export function prefillFieldNames(fields: readonly PrefillField[], counts: { sellers: number; assets: number }, t: ConnectText): string[] {
  const f = t.gateway.prefill.fields;
  return fields.map((field) => {
    switch (field) {
      case "gatewayUrl":
        return f.gatewayUrl;
      case "sellers":
        return counts.sellers > 1 ? f.sellers : f.seller;
      case "assets":
        return counts.assets > 1 ? f.tokens : f.token;
      case "decimals":
        return f.decimals;
      case "perCall":
        return f.perCall;
      case "session":
        return f.session;
    }
  });
}
