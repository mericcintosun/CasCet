/**
 * What is wrong with the /sell setup form (components/pages/sell/build-wizard): the list it shows beside the
 * config, and the issue under each field. Pure, so lib/sell/setup-check.test.ts can check it.
 */
import { cascetConfigSchema } from "@cascet/core";
import { parseAssetInput, type AssetInput, type ResolvedPayTo } from "../casper/keys";
import type { SellDictionary } from "../i18n/en/sell";
import { format } from "../i18n/format";
import { SETUP_EXAMPLES, readPublicUrl, readTokensPerUsd, sellerConfig, splitList, type SetupForm } from "./setup";

/** A config issue. `en`: the message is program text (lib/casper/keys.ts, the gateway's schema), kept in English. */
export interface SetupIssue {
  path: string;
  message: string;
  en: boolean;
}

/** The form field an issue of the config belongs to, by its config path; null when no single field holds it. */
export function fieldOfPath(path: string): string | null {
  const fields: Record<string, string> = {
    name: "srv-name",
    "upstream.command": "srv-cmd",
    "upstream.url": "srv-url",
    port: "port",
    publicUrl: "public-url",
    payTo: "pay-to",
    "asset.packageHash": "asset-hash",
    "asset.name": "asset-name",
    "asset.symbol": "asset-symbol",
    "asset.decimals": "asset-decimals",
    "asset.tokensPerUsd": "rate",
    "facilitator.url": "fac-url",
    "facilitator.apiKey": "fac-key",
    "pricing.default": "default-price",
    "pricing.default.price": "default-price",
  };
  if (Object.hasOwn(fields, path)) return fields[path]!;
  if (path.startsWith("upstream.args")) return "srv-args";
  if (path.startsWith("pricing.freeTools")) return "free-tools";
  return null;
}

/** The form checked: what it reads from its fields, the file it writes and everything wrong with it. */
export interface CheckedSetup {
  /** The token's package hash, as the field holds it (parseAssetInput). */
  asset: AssetInput;
  /** The rate field as a number the gateway accepts (readTokensPerUsd), or null. */
  tokensPerUsd: number | null;
  /** The cascet.config.json of the form, as the file holds it. */
  json: string;
  issues: SetupIssue[];
}

/**
 * Check the form against the gateway's schema. `payee` is the resolved payee (resolvePayTo of lib/casper/keys.ts)
 * and `t` the wizard strings of the page's language. The form's own checks come first, because they explain more
 * than the schema can; the schema then adds an issue for every path they did not name.
 */
export function checkSetup(form: SetupForm, payee: ResolvedPayTo, t: Pick<SellDictionary["wizard"], "issues" | "address">): CheckedSetup {
  const asset = parseAssetInput(form.assetPackageHash);
  const freeTools = splitList(form.freeTools);
  const tokensPerUsd = readTokensPerUsd(form.tokensPerUsd);
  const publicUrl = readPublicUrl(form.publicUrl);
  const config = sellerConfig(form, { payTo: payee.payTo, assetHash: asset.ok ? asset.hash : null });

  const issues: SetupIssue[] = [];
  const own = (path: string, message: string) => issues.push({ path, message, en: false });
  if (payee.issue) issues.push({ path: "payTo", message: payee.issue, en: true });
  if (!asset.ok) {
    if (asset.empty) own("asset.packageHash", t.issues.assetEmpty);
    else issues.push({ path: "asset.packageHash", message: asset.reason, en: true });
  }
  if (tokensPerUsd === null) {
    own("asset.tokensPerUsd", form.tokensPerUsd.trim() ? format(t.issues.rateInvalid, { example: SETUP_EXAMPLES.rate }) : t.issues.rateEmpty);
  }
  if (!/^\d+$/.test(form.port) || Number(form.port) < 1 || Number(form.port) > 65535) own("port", format(t.issues.port, { min: 1, max: 65535 }));
  if (!publicUrl.ok && !publicUrl.empty) own("publicUrl", t.address.errors[publicUrl.code]);
  if (!/^\d+$/.test(form.assetDecimals) || Number(form.assetDecimals) > 18) own("asset.decimals", format(t.issues.decimals, { min: 0, max: 18 }));
  const names = form.tools.map((tool) => tool.name.trim()).filter(Boolean);
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) own(`pricing.tools.${dup}`, t.issues.duplicate);
  const both = freeTools.find((f) => names.includes(f));
  if (both) own("pricing.freeTools", format(t.issues.pricedAndFree, { name: both }));
  const parsed = cascetConfigSchema.safeParse(config);
  if (!parsed.success) {
    for (const iss of parsed.error.issues) {
      const path = iss.path.join(".") || "(root)";
      if (!issues.some((o) => o.path === path)) issues.push({ path, message: iss.message, en: true });
    }
  }
  return { asset, tokensPerUsd, json: JSON.stringify(config, null, 2), issues };
}

/** The issue a field shows under it: the first one whose config path belongs to that field. */
export function issueOfField(issues: readonly SetupIssue[], fieldId: string): SetupIssue | null {
  return issues.find((iss) => fieldOfPath(iss.path) === fieldId) ?? null;
}

/** The issue of one tool row: its name listed twice, or a price the gateway cannot read. */
export function toolIssueOf(issues: readonly SetupIssue[], name: string): SetupIssue | null {
  const n = name.trim();
  return n ? (issues.find((iss) => iss.path === `pricing.tools.${n}` || iss.path.startsWith(`pricing.tools.${n}.`)) ?? null) : null;
}
