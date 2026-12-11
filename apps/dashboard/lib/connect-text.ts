import {
  approxUsd,
  CONNECT_NETWORKS,
  knownToken,
  perCallHintData,
  rawToTokens,
  type AmountResult,
  type ConnectNetwork,
  type ConnectWarning,
  type GatewayQuote,
  type KnownToken,
  type PrefillField,
} from "./connect-config";
import { formatUtcDate } from "./format-date";
import { TOKEN_LABELS, type CasperNetwork } from "./gateways";
import type { Lang } from "./i18n/config";
import type { ConnectDictionary } from "./i18n/en/connect";
import { format } from "./i18n/format";

/**
 * The /connect builder's words in the page's language. lib/connect-config.ts computes the facts (and keeps an
 * English wording its tests pin); this module turns those facts into the dictionary's sentences, so the client
 * builder gets one dictionary slice as a prop and no English from lib/ reaches a Turkish page. Pure functions.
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

/** One connectWarnings() entry in the page's language. */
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
    case "sessionPerToken":
      return format(t.warnings.sessionPerToken, { raw: w.params?.raw ?? "", count: w.params?.count ?? "" });
    case "pinPathRelative":
      return format(t.warnings.pinPathRelative, { default: defaultPins });
    case "jsonKeyPath":
      // Shown in the JSON tab by the builder (setup.json.keyNote*), never in the page's warning list.
      return t.setup.json.keyTitle;
    default:
      return t.warnings[w.code];
  }
}

/** "3 paid tools, 5.85 to 11.7 WCSPR a call", or null: the first token with a price for every tool. */
export function priceSummaryText(quote: GatewayQuote, t: ConnectText, lang: Lang): string | null {
  const token = quote.tokens.find((x) => x.pricesRaw.length > 0);
  if (!token) return null;
  const prices = token.pricesRaw.map((p) => BigInt(p));
  const min = prices.reduce((a, b) => (b < a ? b : a));
  const max = prices.reduce((a, b) => (b > a ? b : a));
  const amount = (v: bigint) => localNumber(rawToTokens(v, token.decimals), lang);
  return format(t.gateway.listed.summary, { count: prices.length, min: amount(min), max: amount(max), symbol: token.symbol });
}

/** The prices line of the listed gateway: summary and date, or the "could not be read" line. */
export function pricesLine(quote: GatewayQuote | null, t: ConnectText, lang: Lang): string {
  const summary = quote ? priceSummaryText(quote, t, lang) : null;
  if (!quote || !summary) return t.gateway.listed.pricesUnread;
  const date = formatUtcDate(quote.asOf, lang);
  return date ? format(t.gateway.listed.prices, { summary, date }) : `${summary}.`;
}

/** The limit hints of lib/connect-config.ts limitHints(), worded in the page's language. */
export interface LimitHintTexts {
  perCallUsd: string | null;
  sessionUsd: string | null;
  rate: string | null;
  perCall: string | null;
  decimals: string | null;
  tokens: string | null;
}

const NO_HINTS: LimitHintTexts = { perCallUsd: null, sessionUsd: null, rate: null, perCall: null, decimals: null, tokens: null };

export function limitHintTexts(
  quote: GatewayQuote | null,
  allowedAssets: readonly string[],
  decimals: number,
  perCallRaw: string | null,
  sessionRaw: string | null,
  t: ConnectText,
  lang: Lang,
): LimitHintTexts {
  if (!quote) return NO_HINTS;
  const h = t.limits.hints;
  const quoted = quote.tokens.filter((x) => allowedAssets.includes(x.asset));
  if (quoted.length === 0) return allowedAssets.length > 0 ? { ...NO_HINTS, tokens: h.tokensNone } : NO_HINTS;
  if (quoted.length > 1) return NO_HINTS;
  const token = quoted[0]!;
  const known = knownToken(token.asset);
  if (token.decimals !== decimals) {
    return {
      ...NO_HINTS,
      decimals: format(h.decimals, {
        token: known ? tokenLabel(known.label, t) : token.symbol,
        tokenDecimals: token.decimals,
        decimals,
      }),
    };
  }
  // "≈ $" only for the official token, at the seller's rate: CasCet's test token has no value.
  const perUsd = known?.issuer === "official" ? token.perUsd : null;
  const date = formatUtcDate(quote.asOf, lang);
  const usd = (raw: string | null) => (perUsd && raw ? approxUsd(raw, token.decimals, perUsd) : null);
  const rate = perUsd
    ? date
      ? format(h.rate, { rate: localNumber(perUsd, lang), symbol: token.symbol, date })
      : format(h.rateNoDate, { rate: localNumber(perUsd, lang), symbol: token.symbol })
    : null;
  const d = perCallRaw ? perCallHintData(perCallRaw, token, CONNECT_NETWORKS.testnet.id === quote.network) : null;
  let perCall: string | null = null;
  if (d?.kind === "belowAll") {
    perCall = format(d.testnet ? h.belowAllTestnet : h.belowAllMainnet, {
      cap: localNumber(d.cap, lang),
      enough: localNumber(d.enoughAmount, lang),
    });
  } else if (d?.kind === "allPass") {
    perCall = format(h.allPass, { max: localNumber(d.max, lang) });
  } else if (d?.kind === "someAbove") {
    perCall = format(d.above === 1 ? h.someAboveOne : h.someAboveMany, { above: d.above, total: d.total, cap: localNumber(d.cap, lang) });
  }
  const usdText = (raw: string | null) => {
    const v = usd(raw);
    return v ? localNumber(v, lang) : null;
  };
  return { perCallUsd: usdText(perCallRaw), sessionUsd: usdText(sessionRaw), rate, perCall, decimals: null, tokens: null };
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
