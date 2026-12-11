"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Info, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { CopyCode } from "@/components/connect/copy-code";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { checkGatewayUrl, parseAssetInput, parsePayeeInput } from "@/lib/casper/keys";
import {
  allowedPayToOf,
  buildClaudeCodeCommand,
  buildClaudeCodeRemoveCommand,
  buildMcpConfig,
  buildShellCommand,
  CLI_PIN_NOTE,
  CONNECT_NETWORKS,
  connectNetworkOf,
  connectWarnings,
  DEFAULT_KEY_PATH,
  fullPathCommand,
  HONEST_LIMITS,
  jsonKeyPathNote,
  knownToken,
  limitHints,
  listedSellerName,
  needsBudgetOverride,
  needsSellerOverride,
  PRESET_TAB_LABELS,
  priceSummary,
  readConnectStart,
  sanitizeServerName,
  sellerRow,
  SESSION_LINE,
  tokensToRaw,
  type ConnectNetwork,
  type ConnectSettings,
  type ConnectStart,
  type ConnectWarning,
  type GatewayQuote,
  type GatewayTab,
  type LimitValues,
} from "@/lib/connect-config";
import type { TokenSuggestion } from "@/lib/connect-tokens";
import { formatUtcDate } from "@/lib/format-date";
import { gatewaysOn, getGateway, NETWORK_LABELS, PUBLIC_TEST_GATEWAY, type Gateway } from "@/lib/gateways";
import { MAINNET_PLANNED_TEXT } from "@/lib/site";
import { useAccountHashes } from "@/lib/use-account-hashes";
import { cn, shortHex } from "@/lib/utils";

export interface ConnectBuilderProps {
  /** Live prices of the preset gateways, read on the server (app/connect/page.tsx). */
  quotes: readonly GatewayQuote[];
  /** The "Tokens" hint for each network (lib/connect-tokens.ts, read on the server). */
  suggestions: Readonly<Record<ConnectNetwork, readonly TokenSuggestion[]>>;
}

/** Settings that do not depend on the gateway. */
interface SharedState {
  keyPath: string;
  keyAlgorithm: "ed25519" | "secp256k1";
  toolPins: string;
  serverName: string;
  allowAnySeller: boolean;
  allowUnlimitedBudget: boolean;
}

const INITIAL_SHARED: SharedState = {
  keyPath: DEFAULT_KEY_PATH,
  keyAlgorithm: "ed25519",
  toolPins: "",
  serverName: "cascet",
  allowAnySeller: false,
  allowUnlimitedBudget: false,
};

type SetupTab = "claude" | "json" | "shell";

/**
 * Whether the Mainnet tab is offered: only once Paid tools lists a mainnet
 * gateway. Until then the page sets up testnet only and says when mainnet is
 * planned, so it never builds an unproven mainnet setup.
 */
const MAINNET_LISTED = gatewaysOn("casper:casper").length > 0;

const splitList = (s: string): string[] => [...new Set(s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

/**
 * /connect: the buyer's limits for one gateway, written as a `claude mcp add`
 * line, an MCP config and a shell command. Everything runs in the browser.
 * The query decides where the form starts (lib/connect-config.ts,
 * readConnectStart): a reviewed preset fills in the first tab without a
 * warning, any other parameter fills in "Another gateway" under one, and no
 * link selects mainnet.
 */
export function ConnectBuilder(props: ConnectBuilderProps) {
  const params = useSearchParams();
  const query = params.toString();
  const start = React.useMemo(() => readConnectStart(new URLSearchParams(query)), [query]);
  // Another link to this page starts the form over; nothing else resets it.
  return <Builder key={query} start={start} {...props} />;
}

function Builder({ start, quotes, suggestions }: ConnectBuilderProps & { start: ConnectStart }) {
  const { prefill, preset } = start;
  const prefilled = prefill.applied.length > 0;
  const [network, setNetwork] = React.useState<ConnectNetwork>("testnet");
  const [gatewayTab, setGatewayTab] = React.useState<GatewayTab>(start.tab);
  const [listed, setListed] = React.useState<LimitValues>(start.listed);
  const [other, setOther] = React.useState<LimitValues>(start.other);
  const [shared, setShared] = React.useState<SharedState>(INITIAL_SHARED);
  const [setupTab, setSetupTab] = React.useState<SetupTab>("claude");
  // Values a link filled in get no "all set" assurance until the user has changed one of them or
  // confirmed the notice. The key file and the other shared settings are never filled in by a link.
  const [edited, setEdited] = React.useState(false);
  const [prefillChecked, setPrefillChecked] = React.useState(false);

  // The preset's gateway runs on testnet, so mainnet always uses the "Another gateway" values.
  const usingListed = network === "testnet" && gatewayTab === "listed";
  const v = usingListed ? listed : other;
  const setValue = <K extends keyof LimitValues>(k: K, value: LimitValues[K]) => {
    if (usingListed) {
      setListed((p) => ({ ...p, [k]: value }));
      return;
    }
    if ((prefill.appliedFields as readonly string[]).includes(k)) setEdited(true);
    setOther((p) => ({ ...p, [k]: value }));
  };
  const setOption = <K extends keyof SharedState>(k: K, value: SharedState[K]) => setShared((p) => ({ ...p, [k]: value }));

  // ── gateway ──
  const gateway = v.gatewayUrl.trim() ? checkGatewayUrl(v.gatewayUrl) : null;
  const gatewayError = !v.gatewayUrl.trim() ? "required" : gateway && !gateway.ok ? gateway.error : null;
  const presetGateway = getGateway(preset.gatewayId);
  const presetQuote = quotes.find((q) => q.gatewayId === preset.gatewayId) ?? null;
  const quote = gateway?.ok ? (quotes.find((q) => q.mcpUrl === gateway.url && connectNetworkOf(q.network) === network) ?? null) : null;

  // ── sellers (public keys are converted to account hashes in the browser) ──
  const sellerEntries = React.useMemo(() => splitList(v.sellers).map((input) => ({ input, parsed: parsePayeeInput(input) })), [v.sellers]);
  const sellerKeys = React.useMemo(
    () => sellerEntries.flatMap((e) => (e.parsed.kind === "public-key" ? [e.parsed.publicKey] : [])),
    [sellerEntries],
  );
  const { conversions, retry: retryConversions } = useAccountHashes(sellerKeys);
  const sellerRows = sellerEntries.map(({ input, parsed }) =>
    sellerRow(input, parsed, parsed.kind === "public-key" ? conversions.get(parsed.publicKey) : undefined),
  );
  const sellersError = sellerRows.find((r) => r.error)?.error ?? null;
  const sellersPending = sellerRows.some((r) => r.pending);
  const allowedPayTo = allowedPayToOf(sellerRows);

  // ── tokens ──
  const assetRows = splitList(v.assets).map((input) => ({ input, parsed: parseAssetInput(input) }));
  const badAsset = assetRows.find((r) => !r.parsed.ok);
  const assetsError = badAsset && !badAsset.parsed.ok ? `${badAsset.input}: ${badAsset.parsed.reason}` : null;
  const allowedAssets = [...new Set(assetRows.flatMap((r) => (r.parsed.ok ? [r.parsed.hash] : [])))];
  const tokenHints = suggestions[network].filter((s) => !allowedAssets.includes(s.hash));
  const addAsset = (hash: string) => setValue("assets", [v.assets.trim(), hash].filter(Boolean).join("\n"));
  const named = allowedAssets.length === 1 ? knownToken(allowedAssets[0]!) : null;
  const unit = named?.symbol ?? "tokens";

  // ── limits ──
  const decimalsOk = /^\d{1,2}$/.test(v.decimals) && Number(v.decimals) <= 18;
  const decimals = decimalsOk ? Number(v.decimals) : 9;
  const perCall = v.perCall.trim() ? tokensToRaw(v.perCall, decimals) : null;
  const session = v.session.trim() ? tokensToRaw(v.session, decimals) : null;
  const perCallRaw = perCall?.ok ? perCall.raw : null;
  const sessionRaw = session?.ok ? session.raw : null;
  const hints = limitHints(quote, allowedAssets, decimals, perCallRaw, sessionRaw);

  // ── shared settings ──
  const keyError = !shared.keyPath.trim() ? "required" : /[\r\n]/.test(shared.keyPath) ? "one line only" : null;
  const pinsError = /[\r\n]/.test(shared.toolPins) ? "one line only" : null;

  // cascet connect refuses to start without sellers, tokens and both limits, unless their opt-out is on:
  // an empty one is still needed, so the page never offers a setup that cannot start.
  const missingSellers = !shared.allowAnySeller && sellerRows.length === 0;
  const missingAssets = !shared.allowAnySeller && assetRows.length === 0;
  const missingLimits = !shared.allowUnlimitedBudget && (!perCall || !session);
  const blocking = [
    gatewayError && "gateway URL",
    sellersError && "seller accounts",
    sellersPending && "seller accounts (converting)",
    missingSellers && "seller accounts",
    assetsError && "tokens",
    missingAssets && "tokens",
    !decimalsOk && "token decimals (Advanced)",
    perCall ? !perCall.ok && "most per call" : !shared.allowUnlimitedBudget && "most per call",
    session ? !session.ok && "most per session" : !shared.allowUnlimitedBudget && "most per session",
    pinsError && "tool pin file (Advanced)",
    keyError && "key file",
  ].filter(Boolean) as string[];

  const settings: ConnectSettings | null =
    blocking.length === 0 && gateway?.ok
      ? {
          gatewayUrl: gateway.url,
          network,
          keyPath: shared.keyPath.trim(),
          keyAlgorithm: shared.keyAlgorithm,
          allowedPayTo,
          allowedAssets,
          maxPerCallRaw: perCallRaw,
          maxSessionRaw: sessionRaw,
          allowAnySeller: shared.allowAnySeller,
          allowUnlimitedBudget: shared.allowUnlimitedBudget,
          toolPinsPath: shared.toolPins.trim() || null,
          serverName: shared.serverName,
        }
      : null;
  const warnings = settings ? connectWarnings(settings, gateway?.ok ? gateway.local : false) : [];
  // A warning for one output (the JSON's key path) shows in that output's tab, which then offers no JSON.
  const pageWarnings = warnings.filter((w) => !w.output);
  const jsonKeyNote = settings ? jsonKeyPathNote(settings.keyPath) : null;
  const keyPathCommand = settings ? fullPathCommand(settings.keyPath) : null;
  // "Your limits are set" only when the setup in the open tab can start.
  const outputReady = setupTab !== "json" || jsonKeyNote === null;
  const showPrefillWarning = !usingListed && prefilled && !prefillChecked;
  const assured = usingListed || !prefilled || edited || prefillChecked;

  const sellerOverrideNeeded = needsSellerOverride({ allowedPayTo, allowedAssets });
  const budgetOverrideNeeded = needsBudgetOverride({ maxPerCallRaw: perCallRaw, maxSessionRaw: sessionRaw });
  const optOuts = [shared.allowAnySeller && sellerOverrideNeeded, shared.allowUnlimitedBudget && budgetOverrideNeeded].filter(Boolean).length;

  const gatewayUrlField = (
    <Field
      id="gateway-url"
      label="Gateway URL"
      hint="The gateway's MCP address: https://… for a remote gateway, plain http only for localhost."
      error={v.gatewayUrl.trim() ? gatewayError : null}
    >
      {(a) => (
        <Input
          id="gateway-url"
          value={v.gatewayUrl}
          onChange={(e) => setValue("gatewayUrl", e.target.value)}
          placeholder="https://gateway.example.com/mcp"
          inputMode="url"
          spellCheck={false}
          autoComplete="off"
          {...a}
        />
      )}
    </Field>
  );

  // The testnet gateways: the reviewed preset's, or another by URL.
  const testnetGateways = (
    <Tabs value={gatewayTab} onValueChange={(t) => setGatewayTab(t === "other" ? "other" : "listed")}>
      <TabsList aria-label="Gateway" className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-auto">
        <TabsTrigger value="listed" className="justify-center text-center">
          {PRESET_TAB_LABELS[preset.id]}
        </TabsTrigger>
        <TabsTrigger value="other" className="justify-center text-center">
          Another gateway
        </TabsTrigger>
      </TabsList>
      <TabsContent value="listed">{presetGateway && <ListedGateway gateway={presetGateway} quote={presetQuote} />}</TabsContent>
      <TabsContent value="other">{gatewayUrlField}</TabsContent>
    </Tabs>
  );

  return (
    <div className="space-y-12">
      {/* ── Gateway ── */}
      <section aria-labelledby="gateway-title" className="space-y-4">
        <SectionHeading id="gateway-title" title="Gateway">
          The paid MCP server your agent calls, and the network it pays on.
        </SectionHeading>
        {showPrefillWarning && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            {/* An h3 under "Gateway", styled as AlertTitle (which is an h5). */}
            <h3 className="mb-1 font-medium leading-none tracking-tight">Prefilled from the link you opened</h3>
            <AlertDescription className="space-y-2">
              <p>
                The link filled in the {listNames(prefill.applied)} under Another gateway. Check every seller, token and limit before
                you copy anything: a link decides where your agent&apos;s payments may go.
                {prefill.requestedMainnet &&
                  (MAINNET_LISTED
                    ? " It also asked for mainnet. This page always starts on testnet; switch to mainnet yourself only if you mean to."
                    : " It also asked for mainnet, which this page does not set up until a mainnet gateway is listed.")}
              </p>
              <Button type="button" size="sm" variant="outline" onClick={() => setPrefillChecked(true)}>
                I have checked them
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-6">
            {MAINNET_LISTED ? (
              <div className="space-y-2">
                <p id="network-label" className="text-sm font-medium">
                  Network
                </p>
                <Tabs value={network} onValueChange={(n) => setNetwork(n === "mainnet" ? "mainnet" : "testnet")}>
                  <TabsList aria-labelledby="network-label" className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
                    <TabsTrigger value="testnet" className="justify-center">
                      Testnet
                    </TabsTrigger>
                    <TabsTrigger value="mainnet" className="justify-center">
                      Mainnet
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="testnet" className="space-y-4">
                    {testnetGateways}
                  </TabsContent>
                  <TabsContent value="mainnet" className="space-y-4 text-sm">
                    <p className="text-muted-foreground">
                      Tokens on {NETWORK_LABELS["casper:casper"]} have value, so keep the limits small. Enter the URL of a gateway
                      listed on{" "}
                      <Link href="/tools#mainnet" className="font-medium text-primary underline underline-offset-4">
                        Paid tools
                      </Link>{" "}
                      or of one you trust.
                    </p>
                    {gatewayUrlField}
                  </TabsContent>
                </Tabs>
              </div>
            ) : (
              <>
                {testnetGateways}
                <p className="text-sm text-muted-foreground">
                  {MAINNET_PLANNED_TEXT}. Mainnet gateways will be listed on{" "}
                  <Link href="/tools#mainnet" className="font-medium text-primary underline underline-offset-4">
                    Paid tools
                  </Link>
                  .
                </p>
              </>
            )}
            <p className="text-xs text-muted-foreground">
              <code className="font-mono">CASCET_NETWORK={CONNECT_NETWORKS[network].id}</code>. The bridge refuses a payment on any
              other network.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* ── Limits ── */}
      <section aria-labelledby="limits-title" className="space-y-4">
        <SectionHeading id="limits-title" title="Limits">
          The bridge checks every payment request against these limits. If one fails, it signs nothing and your agent gets an error
          instead of a charge.
        </SectionHeading>
        <Card>
          <CardContent className="space-y-6 p-4 sm:p-6">
            <div className="space-y-2">
              <Field
                id="sellers"
                label="Seller accounts (payTo)"
                setting="CASCET_ALLOWED_PAYTO"
                hint={
                  <>
                    One per line: a seller&apos;s account hash (<code>00…</code> or <code>account-hash-…</code>) or public key (
                    <code>01…</code> or <code>02…</code>, converted here). A contract package (<code>hash-…</code>) cannot be paid.
                  </>
                }
                error={sellersError}
              >
                {(a) => (
                  <Textarea
                    id="sellers"
                    value={v.sellers}
                    onChange={(e) => setValue("sellers", e.target.value)}
                    placeholder={`00${"0".repeat(64)}`}
                    spellCheck={false}
                    autoComplete="off"
                    className="min-h-[60px] font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
              {sellerRows.length > 0 && (
                <ul className="space-y-1.5" aria-label="Seller accounts">
                  {sellerRows.map((r) => (
                    <li key={r.input} className="flex flex-wrap items-center gap-2 text-xs">
                      {r.value ? (
                        <>
                          <Badge variant={listedSellerName(r.value) ? "success" : "secondary"}>
                            {listedSellerName(r.value) ?? "Seller account"}
                          </Badge>
                          <code className="font-mono text-muted-foreground" title={r.value}>
                            {shortHex(r.value, 10, 6)}
                          </code>
                          {r.note === "converted from public key" && (
                            <span className="text-muted-foreground" title={r.input}>
                              converted from {shortHex(r.input, 8, 4)}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <Badge variant={r.pending ? "secondary" : "destructive"} className="font-mono" title={r.input}>
                            {shortHex(r.input, 10, 6)}
                          </Badge>
                          <span className={r.pending ? "text-muted-foreground" : "min-w-0 text-destructive"}>
                            {r.pending ? "converting…" : r.error}
                          </span>
                          {r.retryable && (
                            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={retryConversions}>
                              Retry
                            </Button>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <Field
                id="assets"
                label="Tokens"
                setting="CASCET_ALLOWED_ASSETS"
                hint={
                  <>
                    One token package per line, <code>hash-…</code> or 64 hex. Allow one token so the session limit is a total.
                  </>
                }
                error={assetsError}
              >
                {(a) => (
                  <Textarea
                    id="assets"
                    value={v.assets}
                    onChange={(e) => setValue("assets", e.target.value)}
                    placeholder="hash-…"
                    spellCheck={false}
                    autoComplete="off"
                    className="min-h-[60px] font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
              {allowedAssets.length > 0 && (
                <ul className="space-y-1.5" aria-label="Tokens">
                  {allowedAssets.map((hash) => {
                    const known = knownToken(hash);
                    const elsewhere = known && known.network !== CONNECT_NETWORKS[network].id;
                    return (
                      <li key={hash} className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant={known?.issuer === "official" ? "success" : "secondary"}>{known?.label ?? "Unlisted token"}</Badge>
                        <code className="font-mono text-muted-foreground" title={hash}>
                          {shortHex(hash, 8, 6)}
                        </code>
                        {elsewhere && (
                          <span className="text-warning">
                            a {NETWORK_LABELS[known.network]} token, so no payment on {CONNECT_NETWORKS[network].label} can use it
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {tokenHints.map((s) => (
                <div key={s.hash} className="space-y-2 rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                  <p>
                    The official token on {CONNECT_NETWORKS[network].label}:{" "}
                    <span className="font-medium text-foreground">{s.label}</span>
                    {s.note && <>, {s.note}</>}.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 font-mono [overflow-wrap:anywhere]">{s.hash}</code>
                    <Button type="button" size="sm" variant="outline" onClick={() => addAsset(s.hash)} aria-label={`Add ${s.label}`}>
                      Add
                    </Button>
                  </div>
                </div>
              ))}
              {hints.tokens && <Note variant="warning">{hints.tokens}</Note>}
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <AmountField
                  id="per-call"
                  label="Most per call"
                  setting="CASCET_MAX_PER_CALL"
                  unit={unit}
                  value={v.perCall}
                  onChange={(x) => setValue("perCall", x)}
                  result={perCall}
                  usd={hints.perCallUsd}
                  placeholder="1"
                />
                <AmountField
                  id="session"
                  label="Most per session"
                  setting="CASCET_MAX_SESSION"
                  unit={unit}
                  value={v.session}
                  onChange={(x) => setValue("session", x)}
                  result={session}
                  usd={hints.sessionUsd}
                  placeholder="60"
                />
              </div>
              <p className="text-xs text-muted-foreground">{SESSION_LINE}</p>
              {hints.rate && <p className="text-xs text-muted-foreground">{hints.rate}</p>}
              {hints.perCall && <Note>{hints.perCall}</Note>}
              {hints.decimals && <Note variant="warning">{hints.decimals}</Note>}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* ── Your setup ── */}
      <section aria-labelledby="setup-title" className="space-y-4">
        <SectionHeading id="setup-title" title="Your setup">
          Copy one of these. Each one starts the bridge with the same limits.
        </SectionHeading>
        <Card>
          <CardContent className="space-y-5 p-4 sm:p-6">
            <Field
              id="key-path"
              label="Key file"
              setting="CASCET_KEY_PATH"
              hint="Where step 1 saved the key. The two commands write ~ as $HOME; the JSON needs the full path."
              error={shared.keyPath && keyError ? keyError : null}
            >
              {(a) => (
                <Input
                  id="key-path"
                  value={shared.keyPath}
                  onChange={(e) => setOption("keyPath", e.target.value)}
                  placeholder={DEFAULT_KEY_PATH}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono text-xs"
                  {...a}
                />
              )}
            </Field>

            <div aria-live="polite" className="space-y-2">
              {!settings ? (
                <Note title="Fill in the form to get your setup">
                  {blocking.length > 0 ? `Still needed: ${blocking.join(", ")}.` : "Enter the gateway URL."}
                  {(missingSellers || missingAssets || missingLimits) &&
                    " cascet connect does not start without them. To leave one out on purpose, use Opt-outs under Advanced."}
                </Note>
              ) : pageWarnings.length > 0 ? (
                pageWarnings.map((w) => <WarningNote key={`${w.field}:${w.message}`} warning={w} />)
              ) : assured && outputReady ? (
                <Note variant="success" title="Your limits are set">
                  The bridge pays only these sellers, in these tokens, up to these amounts.
                </Note>
              ) : null}
            </div>

            {settings && (
              <Tabs value={setupTab} onValueChange={(t) => setSetupTab(t === "json" || t === "shell" ? t : "claude")}>
                <TabsList aria-label="Where to add the bridge" className="grid h-auto w-full grid-cols-3 sm:inline-flex sm:w-auto">
                  <TabsTrigger value="claude" className="justify-center text-center">
                    Claude Code
                  </TabsTrigger>
                  <TabsTrigger value="json" className="justify-center text-center">
                    Cursor and other hosts
                  </TabsTrigger>
                  <TabsTrigger value="shell" className="justify-center text-center">
                    Shell
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="claude" className="space-y-2">
                  <CopyCode code={buildClaudeCodeCommand(settings)} label="the Claude Code command" />
                  <p className="text-xs text-muted-foreground">
                    Run it in a terminal. It adds the bridge to Claude Code for the folder you run it in; to use it in every project,
                    add <code className="font-mono">-s user</code> after <code className="font-mono">claude mcp add</code>.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    To change a limit later, run <code className="font-mono">{buildClaudeCodeRemoveCommand(settings)}</code> (add{" "}
                    <code className="font-mono">-s user</code> if you used it), run the new line, then start a new Claude Code session.
                  </p>
                </TabsContent>
                <TabsContent value="json" className="space-y-2">
                  {jsonKeyNote ? (
                    <>
                      <Note variant="warning" title="Enter the full path to your key file">
                        {jsonKeyNote}
                      </Note>
                      {keyPathCommand && <CopyCode code={keyPathCommand} label="the command that prints the full path" />}
                    </>
                  ) : (
                    <CopyCode code={JSON.stringify(buildMcpConfig(settings), null, 2)} label="the MCP config" />
                  )}
                  <p className="text-xs text-muted-foreground">
                    Cursor: add it to <code className="font-mono">~/.cursor/mcp.json</code>, or to{" "}
                    <code className="font-mono">.cursor/mcp.json</code> in a project. Claude Desktop:{" "}
                    <code className="font-mono">claude_desktop_config.json</code>. Claude Code also reads it from{" "}
                    <code className="font-mono">.mcp.json</code> in a project. Other MCP hosts use the same{" "}
                    <code className="font-mono">mcpServers</code> shape; if your file has one already, add this entry to it.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    To change a limit later, replace this entry with the new one and restart the host.
                  </p>
                </TabsContent>
                <TabsContent value="shell" className="space-y-2">
                  <CopyCode code={buildShellCommand(settings)} label="the shell command" />
                  <p className="text-xs text-muted-foreground">
                    Starts the bridge in a terminal: to test your setup, or for a host that takes a command line.
                  </p>
                </TabsContent>
              </Tabs>
            )}

            {settings && usingListed && presetGateway?.id === PUBLIC_TEST_GATEWAY.id && (
              <p className="text-sm text-muted-foreground">
                Then ask your agent: &ldquo;What is the CSPR price?&rdquo; If the price is above your per-call limit, the bridge
                refuses the call and signs nothing: that is the limit working.
              </p>
            )}

            <p className="text-xs text-muted-foreground">{CLI_PIN_NOTE}</p>

            <div className="rounded-md border border-border p-4">
              <h3 className="text-sm font-semibold">What these limits are, and are not</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {HONEST_LIMITS.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* ── Advanced ── */}
      <section aria-labelledby="advanced-title" className="space-y-4">
        <SectionHeading id="advanced-title" title="Advanced">
          The defaults suit most setups. A change here updates your setup above.
        </SectionHeading>
        <Card>
          <CardContent className="px-4 py-0 sm:px-6">
            <Accordion type="multiple">
              <AccordionItem value="key-type">
                <AccordionTrigger>
                  <TriggerText label="Key type" value={shared.keyAlgorithm} />
                </AccordionTrigger>
                <AccordionContent>
                  <Tabs value={shared.keyAlgorithm} onValueChange={(k) => setOption("keyAlgorithm", k === "secp256k1" ? "secp256k1" : "ed25519")}>
                    <TabsList aria-label="Key type">
                      <TabsTrigger value="ed25519">ed25519</TabsTrigger>
                      <TabsTrigger value="secp256k1">secp256k1</TabsTrigger>
                    </TabsList>
                    <TabsContent value="ed25519" className="text-xs">
                      Public keys that start with 01, like the key from step 1. The default.
                    </TabsContent>
                    <TabsContent value="secp256k1" className="text-xs">
                      Public keys that start with 02. Adds <code className="font-mono">CASCET_KEY_ALGO=secp256k1</code>.
                    </TabsContent>
                  </Tabs>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="decimals">
                <AccordionTrigger>
                  <TriggerText label="Token decimals" value={v.decimals || "none"} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field
                    id="decimals"
                    label="Decimals"
                    hint="9 for Wrapped CSPR and CX402. The limits above are converted to the token's smallest unit with it."
                    error={decimalsOk ? null : "a whole number from 0 to 18"}
                  >
                    {(a) => (
                      <Input
                        id="decimals"
                        value={v.decimals}
                        onChange={(e) => setValue("decimals", e.target.value)}
                        inputMode="numeric"
                        autoComplete="off"
                        className="max-w-[8rem]"
                        {...a}
                      />
                    )}
                  </Field>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="pins">
                <AccordionTrigger>
                  <TriggerText label="Tool pin file" value={shared.toolPins.trim() || "default"} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field
                    id="tool-pins"
                    label="File path"
                    setting="CASCET_TOOL_PINS"
                    hint={
                      <>
                        Leave it empty for <code>~/.cascet/tool-pins.json</code>. The bridge remembers each paid tool there. If a tool
                        changes, it is refused until you review it and pass <code>--accept-tool-changes=&lt;sha256&gt;</code> with the
                        digest the bridge logs.
                      </>
                    }
                    error={pinsError}
                  >
                    {(a) => (
                      <Input
                        id="tool-pins"
                        value={shared.toolPins}
                        onChange={(e) => setOption("toolPins", e.target.value)}
                        placeholder="~/.cascet/tool-pins.json"
                        spellCheck={false}
                        autoComplete="off"
                        className="font-mono text-xs"
                        {...a}
                      />
                    )}
                  </Field>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="name">
                <AccordionTrigger>
                  <TriggerText label="Name in your MCP host" value={sanitizeServerName(shared.serverName)} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field
                    id="server-name"
                    label="Server name"
                    hint={`What Claude Code, Cursor or your MCP host calls the bridge. Written as ${sanitizeServerName(shared.serverName)}.`}
                  >
                    {(a) => (
                      <Input
                        id="server-name"
                        value={shared.serverName}
                        onChange={(e) => setOption("serverName", e.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                        className="max-w-xs"
                        {...a}
                      />
                    )}
                  </Field>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="opt-outs" className="border-b-0">
                <AccordionTrigger>
                  <TriggerText label="Opt-outs" value={optOuts === 0 ? "none" : `${optOuts} on`} />
                </AccordionTrigger>
                <AccordionContent className="space-y-3">
                  <p className="text-xs">
                    cascet connect refuses to start without seller accounts, tokens and both limits. Opt out only if you really mean
                    it; the opt-out is written into your setup, where you can see it.
                  </p>
                  <OptOut
                    id="opt-any-seller"
                    pressed={shared.allowAnySeller}
                    needed={sellerOverrideNeeded}
                    onToggle={() => setOption("allowAnySeller", !shared.allowAnySeller)}
                    label="Allow any seller and token"
                    envVar="CASCET_ALLOW_ANY_SELLER=1"
                    warning="The bridge then pays whatever seller and token a gateway's payment request names."
                    notNeeded="Not needed: seller accounts and tokens are filled in."
                  />
                  <OptOut
                    id="opt-unlimited"
                    pressed={shared.allowUnlimitedBudget}
                    needed={budgetOverrideNeeded}
                    onToggle={() => setOption("allowUnlimitedBudget", !shared.allowUnlimitedBudget)}
                    label="Allow an unlimited budget"
                    envVar="CASCET_ALLOW_UNLIMITED_BUDGET=1"
                    warning="The bridge then keeps paying until the key's balance is gone."
                    notNeeded="Not needed: both limits are filled in."
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** The registry gateway behind the first tab: names from lib/gateways.ts, prices read on the server. */
function ListedGateway({ gateway, quote }: { gateway: Gateway; quote: GatewayQuote | null }) {
  const summary = quote ? priceSummary(quote) : null;
  const date = quote ? formatUtcDate(quote.asOf) : null;
  const testnet = gateway.network === "casper:casper-test";
  return (
    <div className="space-y-1.5 text-sm">
      <p className="font-medium">{gateway.name}</p>
      <p className="text-muted-foreground">
        Run by {gateway.operator} on {NETWORK_LABELS[gateway.network]}
        {testnet && ", paid in test tokens that have no value"}.
      </p>
      <p>
        <code className="font-mono text-xs [overflow-wrap:anywhere]">{gateway.mcpUrl}</code>
      </p>
      <p className="text-muted-foreground">
        {summary ? `${summary}${date ? `, read ${date}` : ""}.` : "Its prices could not be read just now."}{" "}
        <Link href={`/tools#${gateway.id}`} className="font-medium text-primary underline underline-offset-4">
          See its tools and live checks
        </Link>
      </p>
      <p className="text-muted-foreground">
        Everything below is filled in for this gateway.{" "}
        {/* An in-page anchor: a plain link, so the browser scrolls to the setup. */}
        <a href="#setup-title" className="font-medium text-primary underline underline-offset-4">
          Skip to your setup
        </a>
      </p>
    </div>
  );
}

function SectionHeading({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}

/** Props a Field hands to its control: the hint or error it describes, and whether it is invalid. */
interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

/** A labelled control with its setting name (a small hint), and a hint or an error under it. */
function Field({
  id,
  label,
  setting,
  hint,
  error,
  children,
}: {
  id: string;
  label: React.ReactNode;
  setting?: string;
  hint?: React.ReactNode;
  error?: string | null;
  children: (a: FieldA11y) => React.ReactNode;
}) {
  const described = [setting && `${id}-setting`, error ? `${id}-error` : hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {setting && (
          <code id={`${id}-setting`} className="font-mono text-[11px] text-muted-foreground">
            {setting}
          </code>
        )}
      </div>
      {children({ "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs leading-snug text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** "Most per call" / "Most per session": whole tokens, with the token's symbol, ≈ $ and the value the setup gets. */
function AmountField({
  id,
  label,
  setting,
  unit,
  value,
  onChange,
  result,
  usd,
  placeholder,
}: {
  id: string;
  label: string;
  setting: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  result: ReturnType<typeof tokensToRaw> | null;
  usd: string | null;
  placeholder: string;
}) {
  const hint = result?.ok ? [usd && `≈ $${usd}`, `written as ${result.raw}`].filter(Boolean).join(" · ") : `In ${unit}, for example ${placeholder}.`;
  return (
    <Field
      id={id}
      label={
        <>
          {label}
          <span className="sr-only">, in {unit}</span>
        </>
      }
      setting={setting}
      hint={hint}
      error={result && !result.ok ? result.error : null}
    >
      {(a) => (
        <div className="relative">
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            className="pr-20"
            {...a}
          />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {unit}
          </span>
        </div>
      )}
    </Field>
  );
}

/** An accordion trigger's text: the setting on the left, its current value on the right. */
function TriggerText({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pr-3">
      <span>{label}</span>
      <span className="min-w-0 truncate font-mono text-xs font-normal text-muted-foreground">{value}</span>
    </span>
  );
}

/** A static note (role="note", not an alert: it changes as the user types). */
function Note({
  variant = "default",
  title,
  children,
}: {
  variant?: "default" | "warning" | "destructive" | "success";
  title?: string;
  children: React.ReactNode;
}) {
  const Icon = variant === "destructive" ? ShieldAlert : variant === "warning" ? TriangleAlert : variant === "success" ? ShieldCheck : Info;
  return (
    <Alert variant={variant} role="note">
      <Icon aria-hidden />
      {/* Not AlertTitle: its h5 would break the page's heading outline. */}
      {title && <p className="mb-1 font-medium leading-none tracking-tight">{title}</p>}
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

const WARNING_VARIANT: Record<ConnectWarning["level"], "destructive" | "warning" | "default"> = {
  danger: "destructive",
  warning: "warning",
  info: "default",
};

function WarningNote({ warning }: { warning: ConnectWarning }) {
  return <Note variant={WARNING_VARIANT[warning.level]}>{warning.message}</Note>;
}

/** "a, b and c" */
function listNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * One explicit opt-out: a toggle button whose label never changes (aria-pressed
 * says whether it is on). It only works while the limits it skips are empty.
 */
function OptOut({
  id,
  pressed,
  needed,
  onToggle,
  label,
  envVar,
  warning,
  notNeeded,
}: {
  id: string;
  pressed: boolean;
  needed: boolean;
  onToggle: () => void;
  label: string;
  envVar: string;
  warning: string;
  notNeeded: string;
}) {
  const active = pressed && needed;
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="min-w-0 break-all font-mono text-xs">{envVar}</code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={active}
          aria-describedby={`${id}-note`}
          disabled={!needed}
          onClick={onToggle}
          className={cn(active && "border-destructive text-destructive hover:text-destructive")}
        >
          {active && <Check aria-hidden className="h-3.5 w-3.5" />}
          {label}
        </Button>
      </div>
      <p id={`${id}-note`} className={cn("text-xs", active ? "text-destructive" : "text-muted-foreground")}>
        {needed ? warning : notNeeded}
      </p>
    </div>
  );
}
