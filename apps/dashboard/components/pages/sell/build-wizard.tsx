"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ArrowRightLeft, CheckCircle2, Download, Loader2, Plus, TriangleAlert, X } from "lucide-react";
import { DEFAULT_SELF_HOSTED_FACILITATOR_URL, cascetConfigSchema, usdPriceToTokenUnits } from "@cascet/core";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyButton } from "@/components/shared/copy-button";
import { ExternalLink } from "@/components/shared/links";
import { useI18n } from "@/components/i18n/i18n-provider";
import { parseAssetInput, parsePayeeInput, resolvePayTo } from "@/lib/casper/keys";
import { cliCommand, keygenCommand, rawToTokens } from "@/lib/connect/config";
import { localNumber } from "@/lib/connect/text";
import { formatUtcDate } from "@/lib/shared/format-date";
import { format } from "@/lib/i18n/format";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { localizedHref } from "@/lib/i18n/paths";
import {
  CX402_HASH,
  buyerSetupHref,
  initialSetupForm,
  liveRateFor,
  readPublicUrl,
  readTokensPerUsd,
  sellerConfig,
  settlementPreset,
  splitList,
  type LiveRates,
  type Settlement,
  type SetupForm,
  type ToolRow,
} from "@/lib/sell/setup";
import { GITHUB_URL, ONCHAIN_DOC_URL } from "@/lib/site/constants";
import { useAccountHashes } from "@/lib/casper/use-account-hashes";
import { shortHex } from "@/lib/utils";
import { richFormat } from "@/components/i18n/rich-format";

/*
 * Settlement setups that actually settle (M03 / M40), with their tokens in lib/sell/setup.ts. The hosted
 * facilitator sends the CEP-3009 `value` argument; CX402, CasCet's test token, expects `amount`, so it only
 * settles through the self-hosted facilitator.
 */

/** The key file of the self-hosted facilitator's fee payer, in ~/.cascet next to a buyer's agent.pem. */
const FEE_PAYER_KEY_FILE = "fee-payer.pem";
const CONFIG_FILE = "cascet.config.json";
const HOSTED_FACILITATOR_HOST = "x402-facilitator.cspr.cloud";
const SELLER_ENV = "CASCET_SELLER_ACCOUNT_HASH";

/** Example values of the inputs: code, the same in every language. */
const EXAMPLES = {
  name: "my-paid-mcp",
  command: "node",
  args: "./server.js",
  url: "http://localhost:8000/mcp",
  publicUrl: "https://mcp.example.com",
  assetHash: "hash-…",
  rate: "585",
  toolName: "tool_name",
  price: "$0.01",
  freeTools: "ping, list_assets",
  defaultPrice: "$0.005",
} as const;

/** The folder `git clone GITHUB_URL` creates ("CasCet"). */
const CHECKOUT_DIR = new URL(GITHUB_URL).pathname.split("/").filter(Boolean).at(-1) ?? "CasCet";

/**
 * Before the self-hosted facilitator can run: a CasCet checkout to run it from, and a new key for its fee
 * payer, made with the same command as the buyer's key on /connect.
 */
const FACILITATOR_SETUP = [`git clone ${GITHUB_URL} && cd ${CHECKOUT_DIR} && pnpm install && pnpm build`, keygenCommand(FEE_PAYER_KEY_FILE)].join("\n");

/**
 * One line that starts CasCet's self-hosted facilitator for this seller, from the checkout. It only settles to
 * the accounts in CASCET_SELLER_ACCOUNT_HASH and in the tokens in CASCET_ALLOWED_ASSETS (default: CX402).
 * pnpm runs the script from tools/e2e, so the key path is absolute: "$HOME/…" in double quotes.
 */
export function facilitatorHowto(payTo: string | null, assetHash: string | null): string {
  const env = [
    `CASCET_FACILITATOR_KEY="$HOME/.cascet/${FEE_PAYER_KEY_FILE}"`,
    `${SELLER_ENV}=${payTo ?? "00<your account hash>"}`,
    ...(assetHash && assetHash !== CX402_HASH ? [`CASCET_ALLOWED_ASSETS=${assetHash}`] : []),
  ];
  return `${env.join(" ")} pnpm --filter @cascet/e2e facilitator`;
}

const CODE = (s: string) => <code className="font-mono text-foreground">{s}</code>;
const STRONG = (s: string) => <span className="text-foreground">{s}</span>;

/** A command block with its copy button (the old app-card pattern of /build and /connect). */
function CommandBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="relative">
      {/* bg-card: a long command scrolls under the button without showing through it. */}
      <div className="absolute right-2 top-2 rounded-md bg-card">
        <CopyButton text={code} label={label} />
      </div>
      <pre lang="en" tabIndex={0} className="overflow-x-auto rounded-lg border bg-background/50 p-3 pr-12 font-mono text-[11.5px] leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

/** Props a Field hands to its control: the error and hint it describes, and whether it is invalid. */
interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

/** A labelled control with its error (when there is one) and its hint under it, tied with aria-describedby. */
function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: Issue | null;
  children: (a: FieldA11y) => React.ReactNode;
}) {
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children({ "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} lang={error.en ? "en" : undefined} className="text-[11px] leading-snug text-destructive">
          {error.message}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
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

/** A config issue. `en`: the message is program text (lib/casper/keys.ts, the gateway's schema), kept in English. */
interface Issue {
  path: string;
  message: string;
  en: boolean;
}

/** Card titles are headings, one level below the accordion item that holds the form on /sell (an h3). */
function CardHeading({ children }: { children: React.ReactNode }) {
  return (
    <CardTitle className="text-base">
      <h4>{children}</h4>
    </CardTitle>
  );
}

export interface BuildWizardProps {
  t: SellDictionary["wizard"];
  /** How the page names the token of each setup: CX402 (self-hosted) and the official test Wrapped CSPR (hosted). */
  tokens: { selfHosted: string; hosted: string };
  /** Tokens per US dollar of the public test gateway's live prices (lib/sell/setup.ts), or null when unavailable. */
  rates?: LiveRates | null;
}

/**
 * The do-it-yourself seller setup on /sell: a cascet.config.json for Casper testnet, checked against the
 * gateway's schema, and the commands that run it. Every visible word comes from `t` (sell.wizard).
 */
export function BuildWizard({ t, tokens, rates = null }: BuildWizardProps) {
  const { lang } = useI18n();
  const [s, setS] = React.useState<SetupForm>(() => {
    const form = initialSetupForm(rates);
    return { ...form, tools: form.tools.map((tool) => ({ ...tool, description: t.tools.exampleDescription })) };
  });
  const set = <K extends keyof SetupForm>(k: K, v: SetupForm[K]) => setS((p) => ({ ...p, [k]: v }));

  // ── payTo: account hash in, public key converted client-side (M01 / M41) ──
  const payee = React.useMemo(() => parsePayeeInput(s.payTo), [s.payTo]);
  const { conversions, retry: retryConversion } = useAccountHashes(payee.kind === "public-key" ? [payee.publicKey] : []);
  const conversion = payee.kind === "public-key" ? conversions.get(payee.publicKey) : undefined;
  const convertedHash = conversion && "hash" in conversion ? conversion.hash : null;
  const conversionFailure = conversion && "error" in conversion ? conversion : null;
  // The account hash that receives the payments, or null with the reason. Never the raw input (M01).
  const { payTo, issue: payToIssue } = resolvePayTo(payee, conversion);

  const asset = React.useMemo(() => parseAssetInput(s.assetPackageHash), [s.assetPackageHash]);
  const freeTools = React.useMemo(() => splitList(s.freeTools), [s.freeTools]);
  const tokensPerUsd = readTokensPerUsd(s.tokensPerUsd);
  const publicUrl = React.useMemo(() => readPublicUrl(s.publicUrl), [s.publicUrl]);

  const config = React.useMemo(() => sellerConfig(s, { payTo, assetHash: asset.ok ? asset.hash : null }), [s, payTo, asset]);
  const json = React.useMemo(() => JSON.stringify(config, null, 2), [config]);

  // Our own checks first (they explain more than the schema can), then the schema's.
  const issues = React.useMemo(() => {
    const out: Issue[] = [];
    const own = (path: string, message: string) => out.push({ path, message, en: false });
    if (payToIssue) out.push({ path: "payTo", message: payToIssue, en: true });
    if (!asset.ok) {
      if (asset.empty) own("asset.packageHash", t.issues.assetEmpty);
      else out.push({ path: "asset.packageHash", message: asset.reason, en: true });
    }
    if (tokensPerUsd === null) {
      own("asset.tokensPerUsd", s.tokensPerUsd.trim() ? format(t.issues.rateInvalid, { example: EXAMPLES.rate }) : t.issues.rateEmpty);
    }
    if (!/^\d+$/.test(s.port) || Number(s.port) < 1 || Number(s.port) > 65535) own("port", format(t.issues.port, { min: 1, max: 65535 }));
    if (!publicUrl.ok && !publicUrl.empty) own("publicUrl", t.address.errors[publicUrl.code]);
    if (!/^\d+$/.test(s.assetDecimals) || Number(s.assetDecimals) > 18) own("asset.decimals", format(t.issues.decimals, { min: 0, max: 18 }));
    const names = s.tools.map((tool) => tool.name.trim()).filter(Boolean);
    const dup = names.find((n, i) => names.indexOf(n) !== i);
    if (dup) own(`pricing.tools.${dup}`, t.issues.duplicate);
    const both = freeTools.find((f) => names.includes(f));
    if (both) own("pricing.freeTools", format(t.issues.pricedAndFree, { name: both }));
    const parsed = cascetConfigSchema.safeParse(config);
    if (!parsed.success) {
      for (const iss of parsed.error.issues) {
        const path = iss.path.join(".") || "(root)";
        if (!out.some((o) => o.path === path)) out.push({ path, message: iss.message, en: true });
      }
    }
    return out;
  }, [payToIssue, asset, tokensPerUsd, s.tokensPerUsd, s.port, publicUrl, s.assetDecimals, s.tools, freeTools, config, t]);

  // Each field shows its own issue under it; the list beside the config names every issue.
  const errorFor = (fieldId: string): Issue | null => issues.find((iss) => fieldOfPath(iss.path) === fieldId) ?? null;
  // The issue of one tool row: its name listed twice, or a price the gateway cannot read.
  const toolIssueOf = (name: string) => {
    const n = name.trim();
    return n ? (issues.find((iss) => iss.path === `pricing.tools.${n}` || iss.path.startsWith(`pricing.tools.${n}.`)) ?? null) : null;
  };

  /** Per-call price in token units for each tool, when the price, the rate and the asset are valid. */
  const priceOf = React.useCallback(
    (price: string): bigint | null => {
      if (tokensPerUsd === null) return null;
      try {
        return usdPriceToTokenUnits(price.trim(), { decimals: Number(s.assetDecimals), tokensPerUsd });
      } catch {
        return null;
      }
    },
    [s.assetDecimals, tokensPerUsd],
  );
  const decimals = /^\d+$/.test(s.assetDecimals) ? Number(s.assetDecimals) : 9;
  const symbol = s.assetSymbol.trim() || t.tools.tokensFallback;

  // The public test gateway's rate for the token in the form, and the date of its prices.
  const liveRate = liveRateFor(rates, s.assetPackageHash);
  const liveRateDate = rates ? formatUtcDate(rates.asOf, lang) : null;

  const setTool = (i: number, patch: Partial<ToolRow>) =>
    setS((p) => ({ ...p, tools: p.tools.map((tool, idx) => (idx === i ? { ...tool, ...patch } : tool)) }));
  const addTool = () => setS((p) => ({ ...p, tools: [...p.tools, { name: "", price: EXAMPLES.price, description: "" }] }));
  const removeTool = (i: number) => setS((p) => ({ ...p, tools: p.tools.filter((_, idx) => idx !== i) }));
  const choose = (value: string) => setS((p) => ({ ...p, ...settlementPreset(value as Settlement, rates) }));

  // Hand the buyer side to /connect: the public gateway URL, seller, asset, the highest per-call price and a session limit.
  const maxPrice = s.tools.reduce<bigint | null>((m, tool) => {
    const raw = priceOf(tool.price);
    return raw !== null && (m === null || raw > m) ? raw : m;
  }, null);
  // /connect always starts on testnet and only allowlists account hashes (payTo is one).
  const connectHref = buyerSetupHref({ publicUrl: s.publicUrl, payTo, assetHash: asset.ok ? asset.hash : null, perCallRaw: maxPrice, decimals });

  const ConversionIcon = convertedHash ? ArrowRightLeft : conversionFailure ? TriangleAlert : Loader2;
  const howto = facilitatorHowto(payTo, asset.ok ? asset.hash : null);
  const selfHosted = s.settlement === "self-hosted";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      {/* form */}
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader>
            <CardHeading>{t.server.title}</CardHeading>
            <CardDescription>{t.server.lead}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field id="srv-name" label={t.server.name} error={errorFor("srv-name")}>
              {(a) => <Input id="srv-name" value={s.name} onChange={(e) => set("name", e.target.value)} placeholder={EXAMPLES.name} {...a} />}
            </Field>
            <Tabs value={s.upstreamKind} onValueChange={(v) => set("upstreamKind", v as SetupForm["upstreamKind"])}>
              <TabsList aria-label={t.server.transportLabel} className="flex h-auto flex-wrap">
                <TabsTrigger value="stdio">{t.server.stdio}</TabsTrigger>
                <TabsTrigger value="http">{t.server.http}</TabsTrigger>
              </TabsList>
              <TabsContent value="stdio">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="srv-cmd" label={t.server.command} error={errorFor("srv-cmd")}>
                    {(a) => <Input id="srv-cmd" value={s.command} onChange={(e) => set("command", e.target.value)} placeholder={EXAMPLES.command} {...a} />}
                  </Field>
                  <Field id="srv-args" label={t.server.args} hint={t.server.argsHint} error={errorFor("srv-args")}>
                    {(a) => <Input id="srv-args" value={s.args} onChange={(e) => set("args", e.target.value)} placeholder={EXAMPLES.args} {...a} />}
                  </Field>
                </div>
              </TabsContent>
              <TabsContent value="http">
                <Field id="srv-url" label={t.server.url} error={errorFor("srv-url")}>
                  {(a) => <Input id="srv-url" value={s.url} onChange={(e) => set("url", e.target.value)} placeholder={EXAMPLES.url} {...a} />}
                </Field>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardHeading>{t.address.title}</CardHeading>
            <CardDescription>{t.address.lead}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <Field id="port" label={t.address.port} error={errorFor("port")}>
                {(a) => <Input id="port" value={s.port} onChange={(e) => set("port", e.target.value)} inputMode="numeric" {...a} />}
              </Field>
              <Field
                id="public-url"
                label={t.address.publicUrl}
                hint={t.address.publicUrlHint}
                error={errorFor("public-url")}
              >
                {(a) => (
                  <Input
                    id="public-url"
                    value={s.publicUrl}
                    onChange={(e) => set("publicUrl", e.target.value)}
                    placeholder={EXAMPLES.publicUrl}
                    inputMode="url"
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardHeading>{t.payment.title}</CardHeading>
            <CardDescription>{t.payment.lead}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              id="pay-to"
              label={t.payment.payTo}
              hint={richFormat(t.payment.payToHint, { command: cliCommand("account-hash <public-key>") }, { code: CODE })}
              // Empty at first, so its issue waits for input (the list names it); a public key's conversion has its own status box.
              error={payee.kind === "public-key" || !s.payTo.trim() ? null : errorFor("pay-to")}
            >
              {(a) => (
                <Input
                  id="pay-to"
                  value={s.payTo}
                  onChange={(e) => set("payTo", e.target.value)}
                  placeholder={t.payment.payToPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono text-xs"
                  {...a}
                  aria-invalid={a["aria-invalid"] || Boolean(conversionFailure) || undefined}
                />
              )}
            </Field>
            {payee.kind === "public-key" && (
              <Alert variant={conversionFailure ? "destructive" : "default"} role="status">
                <ConversionIcon className={convertedHash || conversionFailure ? undefined : "animate-spin"} />
                <AlertTitle>
                  {convertedHash
                    ? t.payment.converted
                    : conversionFailure?.retryable
                      ? t.payment.converterFailed
                      : conversionFailure
                        ? t.payment.convertFailed
                        : t.payment.converting}
                </AlertTitle>
                <AlertDescription className="space-y-1 break-all font-mono text-[11px]">
                  <div>
                    <span className="text-muted-foreground">{format(t.payment.publicKeyResult, { algorithm: payee.algorithm })} </span>
                    {payee.publicKey}
                  </div>
                  {convertedHash && (
                    <div>
                      <span className="text-muted-foreground">{t.payment.payToResult} </span>00{convertedHash}
                    </div>
                  )}
                  {conversionFailure && <div lang="en">{conversionFailure.error}</div>}
                  {conversionFailure?.retryable && (
                    <Button type="button" size="sm" variant="outline" className="mt-1 font-sans" onClick={retryConversion}>
                      {t.payment.retry}
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardHeading>{t.settle.title}</CardHeading>
            <CardDescription>{t.settle.lead}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs value={s.settlement} onValueChange={choose}>
              {/* Two equal cells, so the long token names wrap inside their tab instead of breaking the row. */}
              <TabsList aria-label={t.settle.tabsLabel} className="grid h-auto w-full grid-cols-1 sm:grid-cols-2">
                <TabsTrigger value="self-hosted" className="h-full justify-center whitespace-normal text-balance text-center">
                  {format(t.settle.selfHostedTab, { token: tokens.selfHosted })}
                </TabsTrigger>
                <TabsTrigger value="hosted" className="h-full justify-center whitespace-normal text-balance text-center">
                  {format(t.settle.hostedTab, { token: tokens.hosted })}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="self-hosted" className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>{richFormat(t.settle.selfHosted1, { token: tokens.selfHosted }, { code: CODE })}</p>
                <p>
                  {richFormat(t.settle.selfHosted2, { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL }, {
                    code: CODE,
                    link: (x) => (
                      <ExternalLink href={ONCHAIN_DOC_URL} className="underline underline-offset-4">
                        {x}
                      </ExternalLink>
                    ),
                  })}
                </p>
              </TabsContent>
              <TabsContent value="hosted" className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>
                  {richFormat(t.settle.hosted1, { host: HOSTED_FACILITATOR_HOST, token: tokens.hosted, otherToken: tokens.selfHosted }, {
                    code: CODE,
                  })}
                </p>
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="asset-hash" label={t.settle.assetHash} hint={t.settle.assetHashHint} error={errorFor("asset-hash")}>
                {(a) => (
                  <Input
                    id="asset-hash"
                    value={s.assetPackageHash}
                    onChange={(e) => set("assetPackageHash", e.target.value)}
                    placeholder={EXAMPLES.assetHash}
                    spellCheck={false}
                    className="font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
              <Field id="asset-name" label={t.settle.assetName} hint={t.settle.assetNameHint} error={errorFor("asset-name")}>
                {(a) => <Input id="asset-name" value={s.assetName} onChange={(e) => set("assetName", e.target.value)} {...a} />}
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field id="asset-symbol" label={t.settle.symbol} error={errorFor("asset-symbol")}>
                {(a) => <Input id="asset-symbol" value={s.assetSymbol} onChange={(e) => set("assetSymbol", e.target.value)} {...a} />}
              </Field>
              <Field id="asset-decimals" label={t.settle.decimals} error={errorFor("asset-decimals")}>
                {(a) => (
                  <Input id="asset-decimals" value={s.assetDecimals} onChange={(e) => set("assetDecimals", e.target.value)} inputMode="numeric" {...a} />
                )}
              </Field>
            </div>
            <Field
              id="rate"
              label={t.settle.rate}
              hint={
                <>
                  {t.settle.rateHint}
                  {liveRate !== null && liveRateDate !== null ? (
                    <> {richFormat(t.settle.rateLive, { rate: liveRate, date: liveRateDate }, { strong: STRONG })}</>
                  ) : rates === null ? (
                    <> {t.settle.rateUnread}</>
                  ) : null}
                </>
              }
              error={errorFor("rate")}
            >
              {(a) => (
                <Input
                  id="rate"
                  value={s.tokensPerUsd}
                  onChange={(e) => set("tokensPerUsd", e.target.value)}
                  inputMode="decimal"
                  placeholder={format(t.settle.rateExample, { rate: EXAMPLES.rate })}
                  className="sm:max-w-[12rem]"
                  {...a}
                />
              )}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="fac-url" label={t.settle.facilitatorUrl} error={errorFor("fac-url")}>
                {(a) => <Input id="fac-url" value={s.facilitatorUrl} onChange={(e) => set("facilitatorUrl", e.target.value)} spellCheck={false} {...a} />}
              </Field>
              <Field
                id="fac-key"
                label={t.settle.facilitatorToken}
                hint={s.settlement === "hosted" ? t.settle.facilitatorTokenHostedHint : t.settle.facilitatorTokenOtherHint}
                error={errorFor("fac-key")}
              >
                {(a) => (
                  <Input
                    id="fac-key"
                    value={s.facilitatorApiKey}
                    onChange={(e) => set("facilitatorApiKey", e.target.value)}
                    placeholder={t.settle.optional}
                    autoComplete="off"
                    {...a}
                  />
                )}
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            {/* On a phone the button sits under the text, so the lead keeps the card's full width. */}
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
              <div>
                <CardHeading>{t.tools.title}</CardHeading>
                <CardDescription>{t.tools.lead}</CardDescription>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addTool} className="shrink-0">
                <Plus aria-hidden className="h-3.5 w-3.5" /> {t.tools.add}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {s.tools.map((tool, i) => {
              const raw = priceOf(tool.price);
              const label = tool.name.trim() || format(t.tools.fallbackName, { n: i + 1 });
              const issue = toolIssueOf(tool.name);
              const onPrice = issue !== null && issue.path.endsWith(".price");
              const errorId = `tool-${i}-error`;
              const unitsId = `tool-${i}-units`;
              const labelClass = "text-xs text-muted-foreground";
              return (
                <div key={i} role="group" aria-label={format(t.tools.group, { n: i + 1 })} className="space-y-2 rounded-md border border-border/70 p-3">
                  {/* On a phone the name takes the first row, the price and the remove button the second. */}
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_auto]">
                    <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-1">
                      <Label htmlFor={`tool-${i}-name`} className={labelClass}>
                        {t.tools.name}
                      </Label>
                      <Input
                        id={`tool-${i}-name`}
                        value={tool.name}
                        onChange={(e) => setTool(i, { name: e.target.value })}
                        placeholder={EXAMPLES.toolName}
                        spellCheck={false}
                        aria-invalid={issue !== null && !onPrice ? true : undefined}
                        aria-describedby={issue !== null && !onPrice ? errorId : undefined}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`tool-${i}-price`} className={labelClass}>
                        {t.tools.price}
                      </Label>
                      <Input
                        id={`tool-${i}-price`}
                        value={tool.price}
                        onChange={(e) => setTool(i, { price: e.target.value })}
                        placeholder={EXAMPLES.price}
                        aria-invalid={onPrice ? true : undefined}
                        aria-describedby={[onPrice ? errorId : null, raw !== null ? unitsId : null].filter(Boolean).join(" ") || undefined}
                      />
                    </div>
                    <Button type="button" size="icon" variant="ghost" onClick={() => removeTool(i)} aria-label={format(t.tools.remove, { name: label })}>
                      <X aria-hidden className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`tool-${i}-desc`} className={labelClass}>
                      {`${t.tools.description} (${t.settle.optional})`}
                    </Label>
                    <Input id={`tool-${i}-desc`} value={tool.description} onChange={(e) => setTool(i, { description: e.target.value })} />
                  </div>
                  {issue !== null && (
                    <p id={errorId} lang={issue.en ? "en" : undefined} className="text-[11px] leading-snug text-destructive">
                      {issue.message}
                    </p>
                  )}
                  {raw !== null && (
                    <p id={unitsId} className="text-[11px] text-muted-foreground">
                      {format(t.tools.units, { amount: localNumber(rawToTokens(raw, decimals), lang), symbol })}
                    </p>
                  )}
                </div>
              );
            })}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="free-tools" label={t.tools.free} hint={t.tools.freeHint} error={errorFor("free-tools")}>
                {(a) => (
                  <Input
                    id="free-tools"
                    value={s.freeTools}
                    onChange={(e) => set("freeTools", e.target.value)}
                    placeholder={format(t.tools.examplePrefix, { value: EXAMPLES.freeTools })}
                    {...a}
                  />
                )}
              </Field>
              <Field id="default-price" label={t.tools.default} hint={t.tools.defaultHint} error={errorFor("default-price")}>
                {(a) => (
                  <Input
                    id="default-price"
                    value={s.defaultPrice}
                    onChange={(e) => set("defaultPrice", e.target.value)}
                    placeholder={format(t.tools.examplePrefix, { value: EXAMPLES.defaultPrice })}
                    {...a}
                  />
                )}
              </Field>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* live output */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardHeading>{CONFIG_FILE}</CardHeading>
              {issues.length === 0 ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {t.config.valid}
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden />{" "}
                  {format(issues.length === 1 ? t.config.issuesOne : t.config.issuesMany, { n: issues.length })}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              {/* No copy or download while the payee is unresolved: a config must never leave this page with a
                  public key, an unconverted value or a contract package as its payTo (M01). */}
              <div className="absolute right-2 top-2 flex gap-1.5 rounded-md bg-card">
                <CopyButton text={json} label={t.config.copyLabel} disabled={Boolean(payToIssue)} disabledReason={t.config.fixPayTo} />
                {payToIssue ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled
                    title={t.config.fixPayTo}
                    aria-label={t.config.downloadBlocked}
                    className="h-8 w-8"
                  >
                    <Download aria-hidden className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button asChild variant="outline" size="icon" className="h-8 w-8">
                    <a href={`data:application/json;charset=utf-8,${encodeURIComponent(json + "\n")}`} download={CONFIG_FILE} aria-label={t.config.download}>
                      <Download aria-hidden className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
              <pre
                lang="en"
                tabIndex={0}
                className="max-h-[22rem] overflow-auto rounded-lg border bg-background/50 p-3 pr-20 font-mono text-[11.5px] leading-relaxed tabular-nums"
              >
                {json}
              </pre>
            </div>
            {/* Always mounted, so the first issue to appear is announced too. */}
            <div aria-live="polite">
              {issues.length > 0 && (
                <ul className="space-y-1 text-[11px] text-destructive">
                  {issues.slice(0, 6).map((iss, i) => (
                    <li key={i}>
                      <span className="font-mono">{iss.path}</span>: <span lang={iss.en ? "en" : undefined}>{iss.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {payTo && (
              <p className="text-[11px] text-muted-foreground">
                {t.config.paysTo.split("{account}").map((part, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && CODE(shortHex(payTo, 10, 6))}
                    {part}
                  </React.Fragment>
                ))}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardHeading>{t.run.title}</CardHeading>
          </CardHeader>
          <CardContent className="space-y-3">
            <ol className="list-decimal space-y-4 pl-4 text-xs leading-relaxed text-muted-foreground marker:text-muted-foreground">
              {selfHosted && (
                <li className="space-y-1.5">
                  <p>{t.run.getCasCet}</p>
                  <CommandBlock code={FACILITATOR_SETUP} label={t.run.getCasCetLabel} />
                  <p>{t.run.fund}</p>
                  <CommandBlock code={howto} label={t.run.facilitatorLabel} />
                </li>
              )}
              <li>{richFormat(t.run.save, { file: CONFIG_FILE }, { code: CODE })}</li>
              <li className="space-y-1.5">
                <p>{selfHosted ? t.run.startSecond : t.run.start}</p>
                <CommandBlock code={cliCommand("wrap")} label={t.run.gatewayLabel} />
              </li>
            </ol>
            {connectHref ? (
              <Button asChild variant="outline" size="sm" className="w-full gap-1.5">
                <Link href={localizedHref(lang, connectHref)}>
                  {t.run.buyerLink} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            ) : (
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t.run.buyerLinkMissing}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

