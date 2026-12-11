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
import { parseAssetInput, parsePayeeInput, resolvePayTo } from "@/lib/casper/keys";
import { cliCommand, rawToTokens, shellQuote } from "@/lib/connect-config";
import { CliPinNote } from "@/components/cli-pin-note";
import {
  CX402_HASH,
  SETUP_TOKENS,
  buyerSetupHref,
  formatUtcDate,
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
import { useAccountHashes } from "@/lib/use-account-hashes";
import { shortHex } from "@/lib/utils";

/*
 * Settlement setups that actually settle (M03 / M40), with their tokens in
 * lib/sell-setup.ts. The hosted facilitator sends the CEP-3009 `value`
 * argument; CX402, CasCet's test token, expects `amount`, so it only settles
 * through the self-hosted facilitator.
 */

/**
 * One line that starts CasCet's self-hosted facilitator for this seller. It
 * only settles to the accounts in CASCET_SELLER_ACCOUNT_HASH and in the tokens
 * in CASCET_ALLOWED_ASSETS (default: CX402, CasCet's testnet token), and pnpm
 * runs the script from tools/e2e, so the key path must be absolute.
 */
function facilitatorHowto(payTo: string | null, assetHash: string | null): string {
  const env = [
    "CASCET_FACILITATOR_KEY=/absolute/path/to/fee-payer.pem",
    `CASCET_SELLER_ACCOUNT_HASH=${payTo ?? "00<your account hash>"}`,
    ...(assetHash && assetHash !== CX402_HASH ? [`CASCET_ALLOWED_ASSETS=${assetHash}`] : []),
  ];
  return `${env.join(" ")} pnpm --filter @cascet/e2e facilitator`;
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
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

  // The server name is user input: shell-quoted like everything else that is copied into a terminal.
  const sellerCommands = [
    cliCommand(`init ${shellQuote(s.name.trim() || "my-paid-mcp")}`),
    `# replace the generated cascet.config.json with the one on this page (or download it)`,
    `${cliCommand("wrap")}   # your MCP server is now paid`,
  ].join("\n");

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
            <Field id="srv-name" label="Name">
              <Input id="srv-name" value={s.name} onChange={(e) => set("name", e.target.value)} placeholder="my-paid-mcp" />
            </Field>
            <Tabs value={s.upstreamKind} onValueChange={(v) => set("upstreamKind", v as SetupForm["upstreamKind"])}>
              <TabsList aria-label="How the gateway reaches your MCP server">
                <TabsTrigger value="stdio">stdio (local process)</TabsTrigger>
                <TabsTrigger value="http">http (remote)</TabsTrigger>
              </TabsList>
              <TabsContent value="stdio">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="srv-cmd" label="Command">
                    <Input id="srv-cmd" value={s.command} onChange={(e) => set("command", e.target.value)} placeholder="node" />
                  </Field>
                  <Field id="srv-args" label="Args" hint="space-separated">
                    <Input id="srv-args" value={s.args} onChange={(e) => set("args", e.target.value)} placeholder="./server.js" />
                  </Field>
                </div>
              </TabsContent>
              <TabsContent value="http">
                <Field id="srv-url" label="Upstream URL">
                  <Input id="srv-url" value={s.url} onChange={(e) => set("url", e.target.value)} placeholder="http://localhost:8000/mcp" />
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
              <Field id="port" label="Gateway port">
                <Input id="port" value={s.port} onChange={(e) => set("port", e.target.value)} inputMode="numeric" />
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
              >
                <Input
                  id="public-url"
                  value={s.publicUrl}
                  onChange={(e) => set("publicUrl", e.target.value)}
                  placeholder="https://mcp.example.com"
                  aria-invalid={!publicUrl.ok && !publicUrl.empty}
                  inputMode="url"
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono text-xs"
                />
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
            >
              <Input
                id="pay-to"
                value={s.payTo}
                onChange={(e) => set("payTo", e.target.value)}
                placeholder="00… account hash, or a 01… / 02… public key"
                aria-invalid={payee.kind === "invalid" || payee.kind === "package" || Boolean(conversionFailure)}
                spellCheck={false}
                autoComplete="off"
                className="font-mono text-xs"
              />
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
                  <code>transfer_with_authorization</code>, so only CasCet&apos;s self-hosted facilitator settles it. Run that
                  facilitator next to your gateway, from a CasCet checkout:
                </p>
                <pre tabIndex={0} className="overflow-x-auto rounded-md border bg-background/50 p-2 font-mono text-[11px] text-foreground">
                  {howto}
                </pre>
                <p>
                  It listens on {DEFAULT_SELF_HOSTED_FACILITATOR_URL}, pays the network fee of each settle from that funded key and
                  only settles to the account in <code>CASCET_SELLER_ACCOUNT_HASH</code> (see docs/onchain.md).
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
              <Field id="asset-hash" label="Token package hash" hint="CEP-18 token with transfer_with_authorization">
                <Input
                  id="asset-hash"
                  value={s.assetPackageHash}
                  onChange={(e) => set("assetPackageHash", e.target.value)}
                  placeholder="hash-…"
                  aria-invalid={!asset.ok && !asset.empty}
                  spellCheck={false}
                  className="font-mono text-xs"
                />
              </Field>
              <Field id="asset-name" label="Token name" hint="must match the token's on-chain name (signed in the authorization)">
                <Input id="asset-name" value={s.assetName} onChange={(e) => set("assetName", e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field id="asset-symbol" label="Symbol">
                <Input id="asset-symbol" value={s.assetSymbol} onChange={(e) => set("assetSymbol", e.target.value)} />
              </Field>
              <Field id="asset-decimals" label="Decimals">
                <Input id="asset-decimals" value={s.assetDecimals} onChange={(e) => set("assetDecimals", e.target.value)} inputMode="numeric" />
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
            >
              <Input
                id="rate"
                value={s.tokensPerUsd}
                onChange={(e) => set("tokensPerUsd", e.target.value)}
                inputMode="decimal"
                placeholder="e.g. 585"
                aria-invalid={tokensPerUsd === null}
                className="sm:max-w-[12rem]"
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="fac-url" label="Facilitator URL">
                <Input id="fac-url" value={s.facilitatorUrl} onChange={(e) => set("facilitatorUrl", e.target.value)} spellCheck={false} />
              </Field>
              <Field
                id="fac-key"
                label="Facilitator access token"
                hint={s.settlement === "hosted" ? "your CSPR.cloud access token" : "only if your facilitator requires one"}
              >
                <Input
                  id="fac-key"
                  value={s.facilitatorApiKey}
                  onChange={(e) => set("facilitatorApiKey", e.target.value)}
                  placeholder="optional"
                  autoComplete="off"
                />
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
              <Button size="sm" variant="outline" onClick={addTool} className="shrink-0">
                <Plus className="h-3.5 w-3.5" /> Tool
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {s.tools.map((t, i) => {
              const raw = priceOf(t.price);
              const label = t.name.trim() || `tool ${i + 1}`;
              return (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2">
                  <Input value={t.name} onChange={(e) => setTool(i, { name: e.target.value })} placeholder="tool_name" aria-label={`Tool ${i + 1} name`} />
                  <Input value={t.price} onChange={(e) => setTool(i, { price: e.target.value })} placeholder="$0.01" aria-label={`${label} price in USD`} />
                  <Button size="icon" variant="ghost" onClick={() => removeTool(i)} aria-label={`Remove ${label}`}>
                    <X className="h-4 w-4" />
                  </Button>
                  <Input
                    value={t.description}
                    onChange={(e) => setTool(i, { description: e.target.value })}
                    placeholder="description (optional)"
                    aria-label={`${label} description`}
                    className="col-span-3"
                  />
                  {raw !== null && (
                    <p className="col-span-3 -mt-1 text-[11px] text-muted-foreground">
                      = {rawToTokens(raw, decimals)} {symbol} per call ({raw.toString()} raw units)
                    </p>
                  )}
                </div>
              );
            })}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="free-tools" label="Free tools" hint="comma-separated; visible and callable without payment">
                <Input id="free-tools" value={s.freeTools} onChange={(e) => set("freeTools", e.target.value)} placeholder="e.g. ping, list_assets" />
              </Field>
              <Field id="default-price" label="Default price" hint="charged for every other tool; blank keeps them hidden">
                <Input id="default-price" value={s.defaultPrice} onChange={(e) => set("defaultPrice", e.target.value)} placeholder="e.g. $0.005" />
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
                <CopyButton text={json} disabled={Boolean(payToIssue)} disabledReason="fix the payTo first" />
                {payToIssue ? (
                  <button
                    type="button"
                    disabled
                    title="fix the payTo first"
                    aria-label="Download cascet.config.json (unavailable: fix the payTo first)"
                    className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-md border border-border/70 bg-background/40 text-muted-foreground opacity-50"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                ) : (
                  <a
                    href={`data:application/json;charset=utf-8,${encodeURIComponent(json + "\n")}`}
                    download="cascet.config.json"
                    aria-label="Download cascet.config.json"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border/70 bg-background/40 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                )}
              </div>
              <pre tabIndex={0} className="max-h-[22rem] overflow-auto rounded-lg border bg-background/50 p-3 pr-20 font-mono text-[11.5px] leading-relaxed tabular-nums">
                {json}
              </pre>
            </div>
            {issues.length > 0 && (
              <ul className="space-y-1 text-[11px] text-destructive" aria-live="polite">
                {issues.slice(0, 6).map((iss, i) => (
                  <li key={i}>
                    <span className="font-mono">{iss.path}</span>: {iss.message}
                  </li>
                ))}
              </ul>
            )}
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
            {s.settlement === "self-hosted" && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">1. Start the self-hosted facilitator (CasCet checkout):</p>
                <div className="relative">
                  <div className="absolute right-2 top-2">
                    <CopyButton text={howto} />
                  </div>
                  <pre tabIndex={0} className="overflow-x-auto rounded-lg border bg-background/50 p-3 pr-12 font-mono text-[11.5px] leading-relaxed">
                    {howto}
                  </pre>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">{s.settlement === "self-hosted" ? "2. " : ""}Start the paid gateway:</p>
              <div className="relative">
                <div className="absolute right-2 top-2">
                  <CopyButton text={sellerCommands} />
                </div>
                <pre tabIndex={0} className="overflow-x-auto rounded-lg border bg-background/50 p-3 pr-12 font-mono text-[11.5px] leading-relaxed">
                  {sellerCommands}
                </pre>
              </div>
            </div>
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
