import { knownToken, listedSellerName } from "@/lib/connect/config";
import { knownTokenLabel, localNumber, usdText, type ConnectText } from "@/lib/connect/text";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways/registry";
import type { Lang } from "@/lib/i18n/config";
import { shortHex } from "@/lib/utils";
import type { ConnectFormState } from "./use-connect-form";

/** The unit the amounts are typed in: the one allowed token's symbol, or "tokens". */
export function tokenUnit(allowedAssets: readonly string[], t: ConnectText): string {
  const named = allowedAssets.length === 1 ? knownToken(allowedAssets[0]!) : null;
  return named?.symbol ?? t.limits.unitTokens;
}

export interface SummaryRow {
  key: "sellers" | "tokens" | "perCall" | "session";
  label: string;
  /** The value in plain words, or null while it is missing or not valid. */
  value: string | null;
  /** "about $0.02", when the amount has a dollar value. */
  note: string | null;
  /** The value holds program text (an account, a token package): lang="en". */
  program: boolean;
  /** An amount: short, kept on one line. */
  amount: boolean;
}

/** The four limits as the setup box lists them, in the names of the home page's playground. */
export function summaryRows(f: ConnectFormState, t: ConnectText, lang: Lang): SummaryRow[] {
  const { form, shared, values } = f;
  const unit = tokenUnit(form.allowedAssets, t);

  const sellerName = (payTo: string) => {
    const name = listedSellerName(payTo);
    if (name === PUBLIC_TEST_GATEWAY.name) return { text: t.names.publicTestName, program: false };
    return name ? { text: name, program: true } : { text: shortHex(payTo, 6, 4), program: true };
  };
  const sellers = form.allowedPayTo.map(sellerName);
  const tokens = form.allowedAssets.map((hash) => {
    const known = knownToken(hash);
    return known ? { text: knownTokenLabel(known, t), program: false } : { text: shortHex(hash, 6, 4), program: true };
  });

  const amount = (typed: string, raw: string | null) => {
    if (raw) return `${localNumber(typed.trim(), lang)} ${unit}`;
    return !typed.trim() && shared.allowUnlimitedBudget ? t.box.noLimit : null;
  };

  return [
    {
      key: "sellers",
      label: t.limits.sellers.label,
      value: sellers.length ? sellers.map((s) => s.text).join(", ") : shared.allowAnySeller ? t.box.anyone : null,
      note: null,
      program: sellers.some((s) => s.program),
      amount: false,
    },
    {
      key: "tokens",
      label: t.limits.tokens.label,
      value: tokens.length ? tokens.map((s) => s.text).join(", ") : shared.allowAnySeller ? t.box.anyToken : null,
      note: null,
      program: tokens.some((s) => s.program),
      amount: false,
    },
    {
      key: "perCall",
      label: t.limits.perCall.label,
      value: amount(values.perCall, form.perCallRaw),
      note: usdText(f.quote, form.allowedAssets, form.perCallRaw, t, lang),
      program: false,
      amount: true,
    },
    {
      key: "session",
      label: t.limits.perSession.label,
      value: amount(values.session, form.sessionRaw),
      note: usdText(f.quote, form.allowedAssets, form.sessionRaw, t, lang),
      program: false,
      amount: true,
    },
  ];
}
