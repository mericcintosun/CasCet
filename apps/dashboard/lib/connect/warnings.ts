/**
 * The safety warnings of a `cascet connect` setup (lib/connect/config.ts): what the chosen settings leave open.
 * Each warning carries a code for the page's own words (lib/connect/text.ts) and the English wording.
 */
import { isAbsolutePath, jsonKeyPathNote, type ConnectSettings } from "./config";

/** What a warning is about, for a page that words it in its own language (lib/i18n/{en,tr}/connect.ts warnings). */
export type ConnectWarningCode =
  | "noSellers"
  | "noSellersOptedOut"
  | "noTokens"
  | "noTokensOptedOut"
  | "noLimit"
  | "noLimitOptedOut"
  | "perCallOverSession"
  | "sessionPerToken"
  | "sessionAnyToken"
  | "mainnet"
  | "localHttp"
  | "jsonKeyPath"
  | "keyPathRelative"
  | "pinPathRelative";

export interface ConnectWarning {
  level: "danger" | "warning" | "info";
  field: "sellers" | "assets" | "budget" | "network" | "gateway" | "key";
  /** The English wording (tests and the docs quote it). */
  message: string;
  code: ConnectWarningCode;
  /** Values the wording needs: noLimit* "missing" ("perCall", "session" or both, comma-joined); sessionPerToken "raw" and "count". */
  params?: Readonly<Record<string, string>>;
  /** Set when only that output is affected; the page shows the warning next to it. */
  output?: "json";
}

export function connectWarnings(s: ConnectSettings, gatewayIsLocal = false): ConnectWarning[] {
  const out: ConnectWarning[] = [];
  if (s.allowedPayTo.length === 0) {
    out.push({
      level: "danger",
      field: "sellers",
      // Worded with the page's labels: "Seller accounts", "Tokens", "Most per call", "Most per session", "Advanced".
      code: s.allowAnySeller ? "noSellersOptedOut" : "noSellers",
      message: s.allowAnySeller
        ? "No seller accounts: with CASCET_ALLOW_ANY_SELLER=1 the bridge pays any seller that a gateway, or anyone in between, names in a payment request."
        : "No seller accounts: cascet connect refuses to start without CASCET_ALLOWED_PAYTO. Add the seller's account hash, or opt out under Advanced.",
    });
  }
  if (s.allowedAssets.length === 0) {
    out.push({
      level: "danger",
      field: "assets",
      code: s.allowAnySeller ? "noTokensOptedOut" : "noTokens",
      message: s.allowAnySeller
        ? "No tokens: a hostile gateway can ask to be paid in a more valuable token that this key holds, and the bridge signs it."
        : "No tokens: cascet connect refuses to start without CASCET_ALLOWED_ASSETS. Add the token's package hash, or opt out under Advanced.",
    });
  }
  if (!s.maxPerCallRaw || !s.maxSessionRaw) {
    const missing = [!s.maxPerCallRaw && "per-call", !s.maxSessionRaw && "session"].filter(Boolean).join(" and ");
    out.push({
      level: "danger",
      field: "budget",
      code: s.allowUnlimitedBudget ? "noLimitOptedOut" : "noLimit",
      params: { missing: [!s.maxPerCallRaw && "perCall", !s.maxSessionRaw && "session"].filter(Boolean).join(",") },
      message: s.allowUnlimitedBudget
        ? `No ${missing} limit: with CASCET_ALLOW_UNLIMITED_BUDGET=1 the bridge keeps paying until the key's balance is gone.`
        : `No ${missing} limit: cascet connect refuses to start without CASCET_MAX_PER_CALL and CASCET_MAX_SESSION. Set both, or opt out under Advanced.`,
    });
  }
  if (s.maxPerCallRaw && s.maxSessionRaw && BigInt(s.maxPerCallRaw) > BigInt(s.maxSessionRaw)) {
    out.push({
      level: "warning",
      field: "budget",
      code: "perCallOverSession",
      message: "Most per call is larger than most per session, so the session limit applies first.",
    });
  }
  // The CLI keeps one session budget per token, and once a token's budget is spent it pays in the next
  // token the gateway offers: the cap bounds the total only when a single token is allowlisted.
  if (s.maxSessionRaw && s.allowedAssets.length > 1) {
    const n = s.allowedAssets.length;
    out.push({
      level: "warning",
      field: "budget",
      code: "sessionPerToken",
      params: { raw: s.maxSessionRaw, count: String(n) },
      message:
        `The session limit applies to each token on its own, as ${s.maxSessionRaw} raw units: with ${n} tokens allowlisted, one running ` +
        "bridge can pay up to that in every one of them in a session, and for a token with fewer decimals it is more whole tokens. " +
        "Allow one token to keep the total within the limit.",
    });
  } else if (s.maxSessionRaw && s.allowedAssets.length === 0 && s.allowAnySeller) {
    out.push({
      level: "warning",
      field: "budget",
      code: "sessionAnyToken",
      message: "The session limit applies to each token on its own, and with no tokens listed the bridge pays in any token: the limit bounds no total.",
    });
  }
  if (s.network === "mainnet") {
    out.push({
      level: "warning",
      field: "network",
      code: "mainnet",
      message: "Mainnet: every paid call spends tokens that have value from this key. Start with small limits and a key that holds only what you are willing to spend.",
    });
  }
  if (gatewayIsLocal) {
    out.push({
      level: "info",
      field: "gateway",
      code: "localHttp",
      message: "Local gateway: plain http is accepted on this machine only. A remote gateway must use https.",
    });
  }
  if (s.keyPath.startsWith("~/")) {
    // The two commands write a leading ~/ as "$HOME/…" (shellPath): only the JSON config cannot use it.
    out.push({ level: "warning", field: "key", code: "jsonKeyPath", message: jsonKeyPathNote(s.keyPath)!, output: "json" });
  } else if (!isAbsolutePath(s.keyPath)) {
    out.push({
      level: "info",
      field: "key",
      code: "keyPathRelative",
      message: "The key file path is relative, so it depends on the folder the bridge starts in. Use the full path, starting with /.",
    });
  }
  if (s.toolPinsPath && !isAbsolutePath(s.toolPinsPath) && !s.toolPinsPath.startsWith("~/")) {
    out.push({
      level: "info",
      field: "key",
      code: "pinPathRelative",
      message:
        "The tool pin file path is relative, so it depends on the folder the MCP host starts the bridge in. Use a full path or ~/…, or leave it empty for the default (~/.cascet/tool-pins.json).",
    });
  }
  return out;
}
