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
import { CopyButton } from "@/components/copy-button";
import { ExternalLink } from "@/components/links";
import { parseAssetInput, parsePayeeInput, resolvePayTo } from "@/lib/casper/keys";
import { cliCommand, keygenCommand, rawToTokens } from "@/lib/connect-config";
import { CliPinNote } from "@/components/cli-pin-note";
import { formatUtcDate } from "@/lib/format-date";
import {
  CX402_HASH,
  SETUP_TOKENS,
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
} from "@/lib/sell-setup";
import { GITHUB_URL, ONCHAIN_DOC_URL } from "@/lib/site";
import { useAccountHashes } from "@/lib/use-account-hashes";
import { shortHex } from "@/lib/utils";

/*
 * Settlement setups that actually settle (M03 / M40), with their tokens in
 * lib/sell-setup.ts. The hosted facilitator sends the CEP-3009 `value`
 * argument; CX402, CasCet's test token, expects `amount`, so it only settles
 * through the self-hosted facilitator.
 */

/** The key file of the self-hosted facilitator's fee payer, in ~/.cascet next to a buyer's agent.pem. */
const FEE_PAYER_KEY_FILE = "fee-payer.pem";

/** The folder `git clone GITHUB_URL` creates ("CasCet"). */
const CHECKOUT_DIR = new URL(GITHUB_URL).pathname.split("/").filter(Boolean).at(-1) ?? "CasCet";

/**
 * Before the self-hosted facilitator can run: a CasCet checkout to run it
 * from, and a new key for its fee payer, made with the same command as the
 * buyer's key on /connect.
 */
const FACILITATOR_SETUP = [
  `git clone ${GITHUB_URL} && cd ${CHECKOUT_DIR} && pnpm install && pnpm build`,
  keygenCommand(FEE_PAYER_KEY_FILE),
].join("\n");

/**
 * One line that starts CasCet's self-hosted facilitator for this seller, from
 * the checkout. It only settles to the accounts in CASCET_SELLER_ACCOUNT_HASH
 * and in the tokens in CASCET_ALLOWED_ASSETS (default: CX402, CasCet's testnet
 * token). pnpm runs the script from tools/e2e, so the key path is absolute:
 * "$HOME/…" in double quotes, which the shell expands.
 */
function facilitatorHowto(payTo: string | null, assetHash: string | null): string {
  const env = [
    `CASCET_FACILITATOR_KEY="$HOME/.cascet/${FEE_PAYER_KEY_FILE}"`,
    `CASCET_SELLER_ACCOUNT_HASH=${payTo ?? "00<your account hash>"}`,
    ...(assetHash && assetHash !== CX402_HASH ? [`CASCET_ALLOWED_ASSETS=${assetHash}`] : []),
  ];
  return `${env.join(" ")} pnpm --filter @cascet/e2e facilitator`;
}

/** A command block with its copy button. */
function CommandBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="relative">
      <div className="absolute right-2 top-2">
        <CopyButton text={code} label={label} />
      </div>
      <pre tabIndex={0} className="overflow-x-auto rounded-lg border bg-background/50 p-3 pr-12 font-mono text-[11.5px] leading-relaxed">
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

/**
 * A labelled control with its error (when there is one) and its hint under it,
 * both tied to the control with aria-describedby, as on /connect.
 */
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
  error?: string | null;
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
        <p id={`${id}-error`} className="text-[11px] leading-snug text-destructive">
          {error}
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
function fieldOfPath(path: string): string | null {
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

/** Card titles are headings, one level below the accordion item that holds the form on /sell (an h3). */
function CardHeading({ children }: { children: React.ReactNode }) {
  return (
    <CardTitle className="text-base">
      <h4>{children}</h4>
    </CardTitle>
  );
}

export interface BuildWizardProps {
  /** Tokens per US dollar of the public test gateway's live prices (lib/sell-setup.ts), or null when unavailable. */
  rates?: LiveRates | null;
}

/**
 * The do-it-yourself seller setup on /sell: a cascet.config.json for Casper
 * testnet, checked against the gateway's schema, and the commands that run it.
 */
export function BuildWizard({ rates = null }: BuildWizardProps) {
  const [s, setS] = React.useState<SetupForm>(() => initialSetupForm(rates));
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

  const config = React.useMemo(
    () => sellerConfig(s, { payTo, assetHash: asset.ok ? asset.hash : null }),
    [s, payTo, asset],
  );

  const json = React.useMemo(() => JSON.stringify(config, null, 2), [config]);

  // Our own checks first (they explain more than the schema can), then the schema's.
  const issues = React.useMemo(() => {
    const out: Array<{ path: string; message: string }> = [];
    if (payToIssue) out.push({ path: "payTo", message: payToIssue });
    if (!asset.ok) out.push({ path: "asset.packageHash", message: asset.empty ? "enter the CEP-18 token's package hash" : asset.reason });
    if (tokensPerUsd === null) {
      out.push({
        path: "asset.tokensPerUsd",
        message: s.tokensPerUsd.trim() ? "a positive number, such as 585" : "enter how many whole tokens equal one US dollar",
      });
    }
    if (!/^\d+$/.test(s.port) || Number(s.port) < 1 || Number(s.port) > 65535) out.push({ path: "port", message: "a port between 1 and 65535" });
    if (!publicUrl.ok && !publicUrl.empty) out.push({ path: "publicUrl", message: publicUrl.reason });
    if (!/^\d+$/.test(s.assetDecimals) || Number(s.assetDecimals) > 18) out.push({ path: "asset.decimals", message: "an integer from 0 to 18" });
    const names = s.tools.map((t) => t.name.trim()).filter(Boolean);
    const dup = names.find((n, i) => names.indexOf(n) !== i);
    if (dup) out.push({ path: `pricing.tools.${dup}`, message: "this tool is listed twice" });
    const both = freeTools.find((f) => names.includes(f));
    if (both) out.push({ path: "pricing.freeTools", message: `"${both}" is both priced and free` });
    const parsed = cascetConfigSchema.safeParse(config);
    if (!parsed.success) {
      for (const iss of parsed.error.issues) {
        const path = iss.path.join(".") || "(root)";
        if (!out.some((o) => o.path === path)) out.push({ path, message: iss.message });
      }
    }
    return out;
  }, [payToIssue, asset, tokensPerUsd, s.tokensPerUsd, s.port, publicUrl, s.assetDecimals, s.tools, freeTools, config]);

  // Each field shows its own issue under it; the list beside the config names every issue.
  const errorFor = (fieldId: string): string | null => issues.find((iss) => fieldOfPath(iss.path) === fieldId)?.message ?? null;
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
  const symbol = s.assetSymbol.trim() || "tokens";

  // The public test gateway's rate for the token in the form, and the date of its prices.
  const liveRate = liveRateFor(rates, s.assetPackageHash);
  const liveRateDate = rates ? formatUtcDate(rates.asOf) : null;

  const setTool = (i: number, patch: Partial<ToolRow>) =>
    setS((p) => ({ ...p, tools: p.tools.map((t, idx) => (idx === i ? { ...t, ...patch } : t)) }));
  const addTool = () => setS((p) => ({ ...p, tools: [...p.tools, { name: "", price: "$0.01", description: "" }] }));
  const removeTool = (i: number) => setS((p) => ({ ...p, tools: p.tools.filter((_, idx) => idx !== i) }));
  const choose = (value: string) => {
    const v = value as Settlement;
    setS((p) => ({ ...p, ...settlementPreset(v, rates) }));
  };

  // Hand the buyer side to /connect: the public gateway URL, seller, asset, the highest per-call price and a session limit.
  const maxPrice = s.tools.reduce<bigint | null>((m, t) => {
    const raw = priceOf(t.price);
    return raw !== null && (m === null || raw > m) ? raw : m;
  }, null);
  // /connect always starts on testnet and only allowlists account hashes (payTo is one).
  const connectHref = buyerSetupHref({
    publicUrl: s.publicUrl,
    payTo,
    assetHash: asset.ok ? asset.hash : null,
    perCallRaw: maxPrice,
    decimals,
  });

  const howto = facilitatorHowto(payTo, asset.ok ? asset.hash : null);
  const selfHosted = s.settlement === "self-hosted";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      {/* form */}
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader>
            <CardHeading>Server</CardHeading>
            <CardDescription>The MCP server you want to monetize. Its code stays unchanged.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field id="srv-name" label="Name" error={errorFor("srv-name")}>
              {(a) => <Input id="srv-name" value={s.name} onChange={(e) => set("name", e.target.value)} placeholder="my-paid-mcp" {...a} />}
            </Field>
            <Tabs value={s.upstreamKind} onValueChange={(v) => set("upstreamKind", v as SetupForm["upstreamKind"])}>
              <TabsList aria-label="How the gateway reaches your MCP server">
                <TabsTrigger value="stdio">stdio (local process)</TabsTrigger>
                <TabsTrigger value="http">http (remote)</TabsTrigger>
              </TabsList>
              <TabsContent value="stdio">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="srv-cmd" label="Command" error={errorFor("srv-cmd")}>
                    {(a) => <Input id="srv-cmd" value={s.command} onChange={(e) => set("command", e.target.value)} placeholder="node" {...a} />}
                  </Field>
                  <Field id="srv-args" label="Args" hint="space-separated" error={errorFor("srv-args")}>
                    {(a) => <Input id="srv-args" value={s.args} onChange={(e) => set("args", e.target.value)} placeholder="./server.js" {...a} />}
                  </Field>
                </div>
              </TabsContent>
              <TabsContent value="http">
                <Field id="srv-url" label="Upstream URL" error={errorFor("srv-url")}>
                  {(a) => (
                    <Input id="srv-url" value={s.url} onChange={(e) => set("url", e.target.value)} placeholder="http://localhost:8000/mcp" {...a} />
                  )}
                </Field>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardHeading>Gateway address</CardHeading>
            <CardDescription>Where the paid gateway listens, and the https address buyers reach it at.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <Field id="port" label="Gateway port" error={errorFor("port")}>
                {(a) => <Input id="port" value={s.port} onChange={(e) => set("port", e.target.value)} inputMode="numeric" {...a} />}
              </Field>
              <Field
                id="public-url"
                label="Public URL (publicUrl)"
                hint={
                  <>
                    The https address of your gateway, with no path. Buyers&apos; bridges reach a remote gateway only over https, so
                    run yours behind an HTTPS reverse proxy. It is written as <code>publicUrl</code> and used for the buyer link.
                  </>
                }
                error={errorFor("public-url")}
              >
                {(a) => (
                  <Input
                    id="public-url"
                    value={s.publicUrl}
                    onChange={(e) => set("publicUrl", e.target.value)}
                    placeholder="https://mcp.example.com"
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
            <CardHeading>Payment</CardHeading>
            <CardDescription>Where earnings go, on Casper testnet.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              id="pay-to"
              label="Seller account hash (payTo)"
              hint={
                <>
                  x402 pays an <span className="text-foreground">account hash</span>, not a public key: <code>00</code> + 64 hex or{" "}
                  <code>account-hash-…</code>. Paste a public key (<code>01…</code> / <code>02…</code>) and it is converted here, or run{" "}
                  <code>{cliCommand("account-hash <public-key>")}</code>. A contract package (<code>hash-…</code>) cannot
                  receive x402 payments yet.
                </>
              }
              // Empty at first, so its issue waits for input (the list names it); a public key's conversion has its own status box.
              error={payee.kind === "public-key" || !s.payTo.trim() ? null : errorFor("pay-to")}
            >
              {(a) => (
                <Input
                  id="pay-to"
                  value={s.payTo}
                  onChange={(e) => set("payTo", e.target.value)}
                  placeholder="00… account hash, or a 01… / 02… public key"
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
                {convertedHash ? <ArrowRightLeft /> : conversionFailure ? <TriangleAlert /> : <Loader2 className="animate-spin" />}
                <AlertTitle>
                  {convertedHash
                    ? "Public key converted to its account hash"
                    : conversionFailure?.retryable
                      ? "Could not load the key converter"
                      : conversionFailure
                        ? "Could not convert this public key"
                        : "Converting the public key…"}
                </AlertTitle>
                <AlertDescription className="space-y-1 break-all font-mono text-[11px]">
                  <div>
                    <span className="text-muted-foreground">public key ({payee.algorithm}): </span>
                    {payee.publicKey}
                  </div>
                  {convertedHash && (
                    <div>
                      <span className="text-muted-foreground">payTo (account hash): </span>00{convertedHash}
                    </div>
                  )}
                  {conversionFailure && <div>{conversionFailure.error}</div>}
                  {conversionFailure?.retryable && (
                    <Button type="button" size="sm" variant="outline" className="mt-1 font-sans" onClick={retryConversion}>
                      Retry
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardHeading>Token &amp; facilitator</CardHeading>
            <CardDescription>A facilitator verifies and settles each payment. Pick a setup that can actually settle.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs value={s.settlement} onValueChange={choose}>
              <TabsList aria-label="Settlement setup" className="flex h-auto flex-wrap">
                <TabsTrigger value="self-hosted">Self-hosted · {SETUP_TOKENS["self-hosted"].label}</TabsTrigger>
                <TabsTrigger value="hosted">Hosted · {SETUP_TOKENS.hosted.label}</TabsTrigger>
              </TabsList>
              <TabsContent value="self-hosted" className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>
                  {SETUP_TOKENS["self-hosted"].label} takes an <code>amount</code> argument in{" "}
                  <code>transfer_with_authorization</code>, so only CasCet&apos;s self-hosted facilitator settles it. You run that
                  facilitator next to your gateway, from a CasCet checkout: Run it has the commands.
                </p>
                <p>
                  It listens on {DEFAULT_SELF_HOSTED_FACILITATOR_URL}, pays the network fee of each settle from a key you fund with
                  testnet CSPR, and only settles to the account in <code>CASCET_SELLER_ACCOUNT_HASH</code> (see{" "}
                  <ExternalLink href={ONCHAIN_DOC_URL} className="underline underline-offset-4">
                    docs/onchain.md
                  </ExternalLink>
                  ).
                </p>
              </TabsContent>
              <TabsContent value="hosted" className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>
                  The hosted facilitator (<code>x402-facilitator.cspr.cloud</code>) needs your CSPR.cloud access key. It only settles
                  CEP-3009 tokens whose <code>transfer_with_authorization</code> takes <code>value</code>, such as the{" "}
                  {SETUP_TOKENS.hosted.label} filled in below. {SETUP_TOKENS["self-hosted"].label} cannot settle there: every
                  settle would revert.
                </p>
                <p>
                  The config also names a public Casper testnet node (<code>settlement.nodeUrl</code>), so the gateway checks each
                  payment on-chain before the hosted facilitator verifies it.
                </p>
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="asset-hash"
                label="Token package hash"
                hint="CEP-18 token with transfer_with_authorization"
                error={errorFor("asset-hash")}
              >
                {(a) => (
                  <Input
                    id="asset-hash"
                    value={s.assetPackageHash}
                    onChange={(e) => set("assetPackageHash", e.target.value)}
                    placeholder="hash-…"
                    spellCheck={false}
                    className="font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
              <Field
                id="asset-name"
                label="Token name"
                hint="must match the token's on-chain name (signed in the authorization)"
                error={errorFor("asset-name")}
              >
                {(a) => <Input id="asset-name" value={s.assetName} onChange={(e) => set("assetName", e.target.value)} {...a} />}
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field id="asset-symbol" label="Symbol" error={errorFor("asset-symbol")}>
                {(a) => <Input id="asset-symbol" value={s.assetSymbol} onChange={(e) => set("assetSymbol", e.target.value)} {...a} />}
              </Field>
              <Field id="asset-decimals" label="Decimals" error={errorFor("asset-decimals")}>
                {(a) => (
                  <Input
                    id="asset-decimals"
                    value={s.assetDecimals}
                    onChange={(e) => set("assetDecimals", e.target.value)}
                    inputMode="numeric"
                    {...a}
                  />
                )}
              </Field>
            </div>
            <Field
              id="rate"
              label="Tokens per US dollar (tokensPerUsd)"
              hint={
                <>
                  How many whole tokens equal one US dollar. The gateway converts every dollar price at this rate, so keep it
                  current.
                  {liveRate !== null && liveRateDate !== null ? (
                    <>
                      {" "}
                      The public test gateway uses <span className="text-foreground">{liveRate}</span> for this token (prices of{" "}
                      <time dateTime={rates?.asOf}>{liveRateDate}</time>).
                    </>
                  ) : rates === null ? (
                    " The public test gateway's prices could not be read just now, so no rate is filled in."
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
                  placeholder="e.g. 585"
                  className="sm:max-w-[12rem]"
                  {...a}
                />
              )}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="fac-url" label="Facilitator URL" error={errorFor("fac-url")}>
                {(a) => (
                  <Input
                    id="fac-url"
                    value={s.facilitatorUrl}
                    onChange={(e) => set("facilitatorUrl", e.target.value)}
                    spellCheck={false}
                    {...a}
                  />
                )}
              </Field>
              <Field
                id="fac-key"
                label="Facilitator access token"
                hint={s.settlement === "hosted" ? "your CSPR.cloud access token" : "only if your facilitator requires one"}
                error={errorFor("fac-key")}
              >
                {(a) => (
                  <Input
                    id="fac-key"
                    value={s.facilitatorApiKey}
                    onChange={(e) => set("facilitatorApiKey", e.target.value)}
                    placeholder="optional"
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
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardHeading>Tools &amp; prices</CardHeading>
                <CardDescription>
                  Price each tool per call, in US dollars. A tool that is neither priced nor listed as free is hidden from buyers,
                  unless you set a default price.
                </CardDescription>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addTool} className="shrink-0">
                <Plus aria-hidden className="h-3.5 w-3.5" /> Add tool
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {s.tools.map((t, i) => {
              const raw = priceOf(t.price);
              const label = t.name.trim() || `tool ${i + 1}`;
              const issue = toolIssueOf(t.name);
              const onPrice = issue !== null && issue.path.endsWith(".price");
              const errorId = `tool-${i}-error`;
              const unitsId = `tool-${i}-units`;
              const labelClass = "text-xs text-muted-foreground";
              return (
                <div key={i} role="group" aria-label={`Tool ${i + 1}`} className="space-y-2 rounded-md border border-border/70 p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-end gap-2">
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={`tool-${i}-name`} className={labelClass}>
                        Tool name
                      </Label>
                      <Input
                        id={`tool-${i}-name`}
                        value={t.name}
                        onChange={(e) => setTool(i, { name: e.target.value })}
                        placeholder="tool_name"
                        spellCheck={false}
                        aria-invalid={issue !== null && !onPrice ? true : undefined}
                        aria-describedby={issue !== null && !onPrice ? errorId : undefined}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`tool-${i}-price`} className={labelClass}>
                        Price (USD)
                      </Label>
                      <Input
                        id={`tool-${i}-price`}
                        value={t.price}
                        onChange={(e) => setTool(i, { price: e.target.value })}
                        placeholder="$0.01"
                        aria-invalid={onPrice ? true : undefined}
                        aria-describedby={[onPrice ? errorId : null, raw !== null ? unitsId : null].filter(Boolean).join(" ") || undefined}
                      />
                    </div>
                    <Button type="button" size="icon" variant="ghost" onClick={() => removeTool(i)} aria-label={`Remove ${label}`}>
                      <X aria-hidden className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`tool-${i}-desc`} className={labelClass}>
                      Description (optional)
                    </Label>
                    <Input id={`tool-${i}-desc`} value={t.description} onChange={(e) => setTool(i, { description: e.target.value })} />
                  </div>
                  {issue !== null && (
                    <p id={errorId} className="text-[11px] leading-snug text-destructive">
                      {issue.message}
                    </p>
                  )}
                  {raw !== null && (
                    <p id={unitsId} className="text-[11px] text-muted-foreground">
                      = {rawToTokens(raw, decimals)} {symbol} per call ({raw.toString()} raw units)
                    </p>
                  )}
                </div>
              );
            })}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="free-tools"
                label="Free tools"
                hint="comma-separated; visible and callable without payment"
                error={errorFor("free-tools")}
              >
                {(a) => (
                  <Input
                    id="free-tools"
                    value={s.freeTools}
                    onChange={(e) => set("freeTools", e.target.value)}
                    placeholder="e.g. ping, list_assets"
                    {...a}
                  />
                )}
              </Field>
              <Field
                id="default-price"
                label="Default price"
                hint="charged for every other tool; blank keeps them hidden"
                error={errorFor("default-price")}
              >
                {(a) => (
                  <Input
                    id="default-price"
                    value={s.defaultPrice}
                    onChange={(e) => set("defaultPrice", e.target.value)}
                    placeholder="e.g. $0.005"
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
              <CardHeading>cascet.config.json</CardHeading>
              {issues.length === 0 ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> valid
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> {issues.length} issue{issues.length === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              {/* No copy or download while the payee is unresolved: a config must never leave this page with a
                  public key, an unconverted value or a contract package as its payTo (M01). */}
              <div className="absolute right-2 top-2 flex gap-1.5">
                <CopyButton text={json} label="cascet.config.json" disabled={Boolean(payToIssue)} disabledReason="fix the payTo first" />
                {payToIssue ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled
                    title="fix the payTo first"
                    aria-label="Download cascet.config.json: not available, fix the payTo first"
                    className="h-8 w-8"
                  >
                    <Download aria-hidden className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button asChild variant="outline" size="icon" className="h-8 w-8">
                    <a
                      href={`data:application/json;charset=utf-8,${encodeURIComponent(json + "\n")}`}
                      download="cascet.config.json"
                      aria-label="Download cascet.config.json"
                    >
                      <Download aria-hidden className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
              <pre tabIndex={0} className="max-h-[22rem] overflow-auto rounded-lg border bg-background/50 p-3 pr-20 font-mono text-[11.5px] leading-relaxed tabular-nums">
                {json}
              </pre>
            </div>
            {/* Always mounted, so the first issue to appear is announced too. */}
            <div aria-live="polite">
              {issues.length > 0 && (
                <ul className="space-y-1 text-[11px] text-destructive">
                  {issues.slice(0, 6).map((iss, i) => (
                    <li key={i}>
                      <span className="font-mono">{iss.path}</span>: {iss.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {payTo && (
              <p className="text-[11px] text-muted-foreground">
                Payments go to <span className="font-mono text-foreground">{shortHex(payTo, 10, 6)}</span>.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardHeading>Run it</CardHeading>
          </CardHeader>
          <CardContent className="space-y-3">
            <ol className="list-decimal space-y-4 pl-4 text-xs leading-relaxed text-muted-foreground marker:text-muted-foreground">
              {selfHosted && (
                <li className="space-y-1.5">
                  <p>Get CasCet and make a key for the facilitator&apos;s fee payer:</p>
                  <CommandBlock code={FACILITATOR_SETUP} label="the checkout and key commands" />
                  <p>
                    Fund the public key it prints with testnet CSPR: each settle pays its network fee from it. Then start the
                    facilitator, from the checkout:
                  </p>
                  <CommandBlock code={howto} label="the facilitator command" />
                </li>
              )}
              <li>
                Save the config above as <code className="text-foreground">cascet.config.json</code> next to your server.
              </li>
              <li className="space-y-1.5">
                <p>{selfHosted ? "In a second terminal, from that folder, start" : "From that folder, start"} the paid gateway:</p>
                <CommandBlock code={cliCommand("wrap")} label="the gateway command" />
              </li>
            </ol>
            <CliPinNote />
            {connectHref ? (
              <Button asChild variant="outline" size="sm" className="w-full gap-1.5">
                <Link href={connectHref}>
                  Set up a buyer for this gateway <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            ) : (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Add your gateway&apos;s public https URL above to get a buyer setup link: it opens the buyer setup with your seller
                account, token, highest price as the per-call limit, and ten calls at that price as the session limit filled in.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
