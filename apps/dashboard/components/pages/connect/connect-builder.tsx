"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Info, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { rich } from "@/components/i18n/rich";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  CLI_SPEC,
  CONNECT_NETWORKS,
  connectNetworkOf,
  connectWarnings,
  CONTRACT_SELLER_ERROR,
  DEFAULT_KEY_PATH,
  fullPathCommand,
  jsonKeyPathNote,
  knownToken,
  listedSellerName,
  needsBudgetOverride,
  needsSellerOverride,
  readConnectStart,
  sanitizeServerName,
  sellerRow,
  tokensToRaw,
  type AmountResult,
  type ConnectNetwork,
  type ConnectSettings,
  type ConnectStart,
  type ConnectWarning,
  type GatewayQuote,
  type GatewayTab,
  type LimitValues,
} from "@/lib/connect-config";
import { amountErrorText, joinList, knownTokenLabel, limitHintTexts, networkName, prefillFieldNames, pricesLine, tokenLabel, warningText, type ConnectText } from "@/lib/connect-text";
import type { TokenSuggestion } from "@/lib/connect-tokens";
import { gatewaysOn, getGateway, PUBLIC_TEST_GATEWAY, type Gateway } from "@/lib/gateways";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { useAccountHashes } from "@/lib/use-account-hashes";
import { cn, shortHex } from "@/lib/utils";
import { richFormat } from "@/components/i18n/rich-format";
import { TerminalCode } from "./terminal-code";

export interface ConnectBuilderProps {
  /** The page's /connect strings (lib/i18n/{en,tr}/connect.ts), passed by the server page. */
  t: ConnectText;
  /** Live prices of the preset gateways, read on the server (app/[lang]/connect/page.tsx). */
  quotes: readonly GatewayQuote[];
  /** The "Tokens" hint for each network (lib/connect-tokens.ts, read on the server). */
  suggestions: Readonly<Record<ConnectNetwork, readonly TokenSuggestion[]>>;
}

/** Product names and file names: the same in every language. */
const CLAUDE_CODE = "Claude Code";
const MCP_JSON_TITLE = "mcp.json";
const DEFAULT_TOOL_PINS = "~/.cascet/tool-pins.json";
const ACCEPT_FLAG = "--accept-tool-changes=<sha256>";
const SCOPE_FLAG = "-s user";
const ADD_CMD = "claude mcp add";
const ASSET_PLACEHOLDER = "hash-…";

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

/** The Mainnet tab is offered only once Paid tools lists a mainnet gateway; until then the page sets up testnet only. */
const MAINNET_LISTED = gatewaysOn("casper:casper").length > 0;

const splitList = (s: string): string[] => [...new Set(s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

const inlineCode = (s: string) => <code className="font-mono text-foreground">{s}</code>;

/**
 * /connect: the buyer's limits for one gateway, written as a `claude mcp add` line, an MCP config and a shell
 * command. Everything runs in the browser. The query decides where the form starts (readConnectStart): a
 * reviewed preset (?preset=public-test) fills in the first tab without a warning, any other parameter fills in
 * "Another gateway" under one, and no link selects mainnet. The old /connect look: form cards on the left, the
 * output card on the right (first below lg).
 */
export function ConnectBuilder(props: ConnectBuilderProps) {
  const params = useSearchParams();
  const query = params.toString();
  const start = React.useMemo(() => readConnectStart(new URLSearchParams(query)), [query]);
  // Another link to this page starts the form over; nothing else resets it.
  return <Builder key={query} start={start} {...props} />;
}

function Builder({ start, quotes, suggestions, t }: ConnectBuilderProps & { start: ConnectStart }) {
  const { lang } = useI18n();
  const { prefill, preset } = start;
  const prefilled = prefill.applied.length > 0;
  const [network, setNetwork] = React.useState<ConnectNetwork>("testnet");
  const [gatewayTab, setGatewayTab] = React.useState<GatewayTab>(start.tab);
  const [listed, setListed] = React.useState<LimitValues>(start.listed);
  const [other, setOther] = React.useState<LimitValues>(start.other);
  const [shared, setShared] = React.useState<SharedState>(INITIAL_SHARED);
  const [setupTab, setSetupTab] = React.useState<SetupTab>("claude");
  // Values a link filled in get no "all set" assurance until the user has changed one of them or confirmed the notice.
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
  /** A seller error in the page's language where we have the words; the key parser's own text otherwise (program output). */
  const sellerErrorText = (error: string) => (error === CONTRACT_SELLER_ERROR ? t.limits.sellers.contractPackage : error);
  const sellersErrorRaw = sellerRows.find((r) => r.error)?.error ?? null;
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
  const unit = named?.symbol ?? t.limits.unitTokens;

  // ── limits ──
  const decimalsOk = /^\d{1,2}$/.test(v.decimals) && Number(v.decimals) <= 18;
  const decimals = decimalsOk ? Number(v.decimals) : 9;
  const perCall = v.perCall.trim() ? tokensToRaw(v.perCall, decimals) : null;
  const session = v.session.trim() ? tokensToRaw(v.session, decimals) : null;
  const perCallRaw = perCall?.ok ? perCall.raw : null;
  const sessionRaw = session?.ok ? session.raw : null;
  const hints = limitHintTexts(quote, allowedAssets, decimals, perCallRaw, sessionRaw, t, lang);

  // ── shared settings ──
  const keyError = !shared.keyPath.trim() ? t.errors.required : /[\r\n]/.test(shared.keyPath) ? t.errors.oneLine : null;
  const pinsError = /[\r\n]/.test(shared.toolPins) ? t.errors.oneLine : null;

  // cascet connect refuses to start without sellers, tokens and both limits, unless their opt-out is on.
  const f = t.setup.fill.fields;
  const missingSellers = !shared.allowAnySeller && sellerRows.length === 0;
  const missingAssets = !shared.allowAnySeller && assetRows.length === 0;
  const missingLimits = !shared.allowUnlimitedBudget && (!perCall || !session);
  const blocking = [
    ...new Set(
      [
        gatewayError && f.gatewayUrl,
        sellersErrorRaw && f.sellers,
        sellersPending && f.sellersConverting,
        missingSellers && f.sellers,
        assetsError && f.tokens,
        missingAssets && f.tokens,
        !decimalsOk && f.decimals,
        perCall ? !perCall.ok && f.perCall : !shared.allowUnlimitedBudget && f.perCall,
        session ? !session.ok && f.perSession : !shared.allowUnlimitedBudget && f.perSession,
        pinsError && f.pins,
        keyError && f.keyFile,
      ].filter((x): x is string => typeof x === "string"),
    ),
  ];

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
  const jsonKeyBlocked = settings ? jsonKeyPathNote(settings.keyPath) !== null : false;
  const keyPathCommand = settings ? fullPathCommand(settings.keyPath) : null;
  const outputReady = setupTab !== "json" || !jsonKeyBlocked;
  const showPrefillWarning = !usingListed && prefilled && !prefillChecked;
  const assured = usingListed || !prefilled || edited || prefillChecked;

  const sellerOverrideNeeded = needsSellerOverride({ allowedPayTo, allowedAssets });
  const budgetOverrideNeeded = needsBudgetOverride({ maxPerCallRaw: perCallRaw, maxSessionRaw: sessionRaw });
  const optOuts = [shared.allowAnySeller && sellerOverrideNeeded, shared.allowUnlimitedBudget && budgetOverrideNeeded].filter(Boolean).length;

  const toolsLink = (s: string) => (
    <Link href={localizedHref(lang, "/tools#mainnet")} className="font-medium text-primary underline-offset-4 hover:underline">
      {s}
    </Link>
  );

  const gatewayUrlField = (
    <Field id="gateway-url" label={t.gateway.url.label} hint={t.gateway.url.hint} error={v.gatewayUrl.trim() ? gatewayError : null} errorIsProgram>
      {(a) => (
        <Input
          id="gateway-url"
          value={v.gatewayUrl}
          onChange={(e) => setValue("gatewayUrl", e.target.value)}
          placeholder="https://gateway.example.com/mcp"
          inputMode="url"
          spellCheck={false}
          autoComplete="off"
          className="font-mono text-xs"
          {...a}
        />
      )}
    </Field>
  );

  const testnetGateways = (
    <Tabs value={gatewayTab} onValueChange={(x) => setGatewayTab(x === "other" ? "other" : "listed")} className="space-y-4">
      <TabsList aria-label={t.gateway.tabsLabel} className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-auto">
        <TabsTrigger value="listed" className="h-auto justify-center whitespace-normal text-center">
          {t.names.publicTestTab}
        </TabsTrigger>
        <TabsTrigger value="other" className="h-auto justify-center whitespace-normal text-center">
          {t.gateway.tabOther}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="listed" className="mt-0">
        {presetGateway && <ListedGateway gateway={presetGateway} quote={presetQuote} t={t} />}
      </TabsContent>
      <TabsContent value="other" className="mt-0">
        {gatewayUrlField}
      </TabsContent>
    </Tabs>
  );

  // ── the state line above the output: what is missing, the warnings, or "Your limits are set" ──
  let status: React.ReactNode = null;
  if (!settings) {
    status = (
      <Note title={t.setup.fill.title}>
        {blocking.length > 0 ? format(t.setup.fill.stillNeeded, { fields: blocking.join(", ") }) : t.setup.fill.enterUrl}
        {(missingSellers || missingAssets || missingLimits) && ` ${t.setup.fill.cannotStart}`}
      </Note>
    );
  } else if (pageWarnings.length > 0) {
    status = pageWarnings.map((w) => <WarningNote key={w.code} warning={w} t={t} />);
  } else if (assured && outputReady) {
    status = (
      <Note variant="success" title={t.setup.ready.title}>
        {t.setup.ready.body}
      </Note>
    );
  }

  // ── the output card (right column; first below lg) ──
  const setupCard = (
    <Card className="glow-primary border-primary/30">
      <CardHeader>
        <CardTitle className="text-base">
          <h2 id="setup-title" className="scroll-mt-24">
            {t.setup.title}
          </h2>
        </CardTitle>
        <CardDescription>{t.setup.lead}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Field id="key-path" label={t.setup.keyPath.label} setting="CASCET_KEY_PATH" hint={t.setup.keyPath.hint} error={shared.keyPath ? keyError : null}>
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
          {status}
        </div>

        {settings && (
          <Tabs value={setupTab} onValueChange={(x) => setSetupTab(x === "json" || x === "shell" ? x : "claude")} className="space-y-3">
            <TabsList aria-label={t.setup.tabs.label} className="grid h-auto w-full grid-cols-3">
              <TabsTrigger value="claude" className="h-auto justify-center whitespace-normal px-2 text-center text-xs sm:text-sm">
                {CLAUDE_CODE}
              </TabsTrigger>
              <TabsTrigger value="json" className="h-auto justify-center whitespace-normal px-2 text-center text-xs sm:text-sm">
                {t.setup.tabs.json}
              </TabsTrigger>
              <TabsTrigger value="shell" className="h-auto justify-center whitespace-normal px-2 text-center text-xs sm:text-sm">
                {t.setup.tabs.shell}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="claude" className="mt-0 space-y-2">
              <TerminalCode code={buildClaudeCodeCommand(settings)} copyLabel={t.setup.claude.copyLabel} />
              <Small>{richFormat(t.setup.claude.run, { scopeFlag: SCOPE_FLAG, addCmd: ADD_CMD }, { code: inlineCode })}</Small>
              <Small>
                {richFormat(t.setup.claude.change, { removeCmd: buildClaudeCodeRemoveCommand(settings), scopeFlag: SCOPE_FLAG }, {
                  code: inlineCode,
                })}
              </Small>
            </TabsContent>
            <TabsContent value="json" className="mt-0 space-y-2">
              {jsonKeyBlocked ? (
                <>
                  <Note variant="warning" title={t.setup.json.keyTitle}>
                    {keyPathCommand
                      ? richFormat(t.setup.json.keyNoteHome, { command: keyPathCommand }, { code: inlineCode })
                      : t.setup.json.keyNoteOther}
                  </Note>
                  {keyPathCommand && <TerminalCode code={keyPathCommand} copyLabel={t.setup.json.pathCopyLabel} />}
                </>
              ) : (
                <TerminalCode code={JSON.stringify(buildMcpConfig(settings), null, 2)} copyLabel={t.setup.json.copyLabel} title={MCP_JSON_TITLE} tone="plain" />
              )}
              <Small>
                {richFormat(
                  t.setup.json.where,
                  {
                    cursorGlobal: "~/.cursor/mcp.json",
                    cursorProject: ".cursor/mcp.json",
                    desktop: "claude_desktop_config.json",
                    mcpJson: ".mcp.json",
                    shape: "mcpServers",
                  },
                  { code: inlineCode },
                )}
              </Small>
              <Small>{t.setup.json.change}</Small>
            </TabsContent>
            <TabsContent value="shell" className="mt-0 space-y-2">
              <TerminalCode code={buildShellCommand(settings)} copyLabel={t.setup.shell.copyLabel} />
              <Small>{t.setup.shell.note}</Small>
            </TabsContent>
          </Tabs>
        )}

        {settings && usingListed && presetGateway?.id === PUBLIC_TEST_GATEWAY.id && (
          <p className="text-sm leading-relaxed text-muted-foreground">{t.setup.tryIt}</p>
        )}

        <Small>{format(t.setup.pinNote, { version: CLI_SPEC })}</Small>

        <div className="rounded-lg border border-border bg-muted/40 p-4">
          <h3 className="text-sm font-semibold">{t.setup.honest.title}</h3>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
            {[t.setup.honest.items.bridge, t.setup.honest.items.session, t.setup.honest.items.ceiling].map((line) => (
              <li key={line} className="flex gap-2.5">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="min-w-0 space-y-6">
        {/* ── Gateway ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              <h2 id="gateway-title">{t.gateway.title}</h2>
            </CardTitle>
            <CardDescription>{t.gateway.lead}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {showPrefillWarning && (
              <Alert variant="warning">
                <TriangleAlert aria-hidden />
                <h3 className="mb-1 font-medium leading-none tracking-tight">{t.gateway.prefill.title}</h3>
                <AlertDescription className="space-y-2">
                  <p>
                    {format(t.gateway.prefill.body, {
                      fields: joinList(prefillFieldNames(prefill.appliedFields, { sellers: prefill.sellers.length, assets: prefill.assets.length }, t), t),
                    })}
                    {prefill.requestedMainnet && ` ${MAINNET_LISTED ? t.gateway.prefill.mainnetListed : t.gateway.prefill.mainnetUnlisted}`}
                  </p>
                  <Button type="button" size="sm" variant="outline" onClick={() => setPrefillChecked(true)}>
                    {t.gateway.prefill.confirm}
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {MAINNET_LISTED ? (
              <div className="space-y-2">
                <p id="network-label" className="text-sm font-medium">
                  {t.gateway.network.label}
                </p>
                <Tabs value={network} onValueChange={(n) => setNetwork(n === "mainnet" ? "mainnet" : "testnet")} className="space-y-4">
                  <TabsList aria-labelledby="network-label" className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
                    <TabsTrigger value="testnet" className="justify-center">
                      {t.gateway.network.testnet}
                    </TabsTrigger>
                    <TabsTrigger value="mainnet" className="justify-center">
                      {t.gateway.network.mainnet}
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="testnet" className="mt-0 space-y-4">
                    {testnetGateways}
                  </TabsContent>
                  <TabsContent value="mainnet" className="mt-0 space-y-4 text-sm">
                    <p className="text-muted-foreground">
                      {richFormat(t.gateway.network.mainnetBody, { network: t.names.mainnet }, { link: toolsLink })}
                    </p>
                    {gatewayUrlField}
                  </TabsContent>
                </Tabs>
              </div>
            ) : (
              <>
                {testnetGateways}
                <p className="text-sm text-muted-foreground">{rich(t.gateway.network.planned, { link: toolsLink })}</p>
              </>
            )}
            <Small>{richFormat(t.gateway.network.note, { env: `CASCET_NETWORK=${CONNECT_NETWORKS[network].id}` }, { code: inlineCode })}</Small>
          </CardContent>
        </Card>

        {/* ── Limits ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              <h2 id="limits-title">{t.limits.title}</h2>
            </CardTitle>
            <CardDescription>{t.limits.lead}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Field
                id="sellers"
                label={t.limits.sellers.label}
                setting="CASCET_ALLOWED_PAYTO"
                hint={rich(t.limits.sellers.hint, { code: inlineCode })}
                error={sellersErrorRaw ? sellerErrorText(sellersErrorRaw) : null}
                errorIsProgram={sellersErrorRaw !== null && sellersErrorRaw !== CONTRACT_SELLER_ERROR}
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
                <ul className="space-y-1.5" aria-label={t.limits.sellers.label}>
                  {sellerRows.map((r) => (
                    <li key={r.input} className="flex flex-wrap items-center gap-2 text-xs">
                      {r.value ? (
                        <>
                          <Badge variant={listedSellerName(r.value) ? "success" : "secondary"}>
                            {listedSellerName(r.value) === PUBLIC_TEST_GATEWAY.name ? t.names.publicTestName : (listedSellerName(r.value) ?? t.limits.sellers.unnamed)}
                          </Badge>
                          <code className="font-mono text-muted-foreground" title={r.value}>
                            {shortHex(r.value, 10, 6)}
                          </code>
                          {r.note === "converted from public key" && (
                            <span className="text-muted-foreground" title={r.input}>
                              {format(t.limits.sellers.converted, { key: shortHex(r.input, 8, 4) })}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <Badge variant={r.pending ? "secondary" : "destructive"} className="font-mono" title={r.input}>
                            {shortHex(r.input, 10, 6)}
                          </Badge>
                          {r.pending ? (
                            <span className="text-muted-foreground">{t.limits.sellers.converting}</span>
                          ) : (
                            <span className="min-w-0 text-destructive" lang={r.error === CONTRACT_SELLER_ERROR ? undefined : "en"}>
                              {r.error ? sellerErrorText(r.error) : null}
                            </span>
                          )}
                          {r.retryable && (
                            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={retryConversions}>
                              {t.limits.sellers.retry}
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
                label={t.limits.tokens.label}
                setting="CASCET_ALLOWED_ASSETS"
                hint={rich(t.limits.tokens.hint, { code: inlineCode })}
                error={assetsError}
                errorIsProgram
              >
                {(a) => (
                  <Textarea
                    id="assets"
                    value={v.assets}
                    onChange={(e) => setValue("assets", e.target.value)}
                    placeholder={ASSET_PLACEHOLDER}
                    spellCheck={false}
                    autoComplete="off"
                    className="min-h-[60px] font-mono text-xs"
                    {...a}
                  />
                )}
              </Field>
              {allowedAssets.length > 0 && (
                <ul className="space-y-1.5" aria-label={t.limits.tokens.label}>
                  {allowedAssets.map((hash) => {
                    const known = knownToken(hash);
                    const elsewhere = known && known.network !== CONNECT_NETWORKS[network].id;
                    return (
                      <li key={hash} className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant={known?.issuer === "official" ? "success" : "secondary"}>{knownTokenLabel(known, t)}</Badge>
                        <code className="font-mono text-muted-foreground" title={hash}>
                          {shortHex(hash, 8, 6)}
                        </code>
                        {elsewhere && (
                          <span className="text-warning">
                            {format(t.limits.tokens.otherNetwork, { tokenNetwork: networkName(known.network, t), network: networkName(network, t) })}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {tokenHints.map((s) => (
                <div key={s.hash} className="space-y-2 rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  <p>
                    {richFormat(
                      s.note ? t.limits.tokens.suggestWithNote : t.limits.tokens.suggest,
                      { network: networkName(network, t), label: tokenLabel(s.label, t), note: t.limits.tokens.mainnetNote },
                      { strong: (x) => <span className="font-medium text-foreground">{x}</span> },
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 font-mono [overflow-wrap:anywhere]">{s.hash}</code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => addAsset(s.hash)}
                      aria-label={format(t.limits.tokens.addAria, { label: tokenLabel(s.label, t) })}
                    >
                      {t.limits.tokens.add}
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
                  label={t.limits.perCall.label}
                  setting="CASCET_MAX_PER_CALL"
                  unit={unit}
                  value={v.perCall}
                  onChange={(x) => setValue("perCall", x)}
                  result={perCall}
                  usd={hints.perCallUsd}
                  placeholder="1"
                  t={t}
                />
                <AmountField
                  id="session"
                  label={t.limits.perSession.label}
                  setting="CASCET_MAX_SESSION"
                  unit={unit}
                  value={v.session}
                  onChange={(x) => setValue("session", x)}
                  result={session}
                  usd={hints.sessionUsd}
                  placeholder="60"
                  t={t}
                />
              </div>
              <Small>{t.limits.sessionLine}</Small>
              {hints.rate && <Small>{hints.rate}</Small>}
              {hints.perCall && <Note>{hints.perCall}</Note>}
              {hints.decimals && <Note variant="warning">{hints.decimals}</Note>}
            </div>
          </CardContent>
        </Card>

        {/* ── Advanced ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              <h2 id="advanced-title">{t.advanced.title}</h2>
            </CardTitle>
            <CardDescription>{t.advanced.lead}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Accordion type="multiple">
              <AccordionItem value="key-type">
                <AccordionTrigger className="text-sm">
                  <TriggerText label={t.advanced.keyType.trigger} value={shared.keyAlgorithm} />
                </AccordionTrigger>
                <AccordionContent>
                  <Tabs value={shared.keyAlgorithm} onValueChange={(k) => setOption("keyAlgorithm", k === "secp256k1" ? "secp256k1" : "ed25519")} className="space-y-3">
                    <TabsList aria-label={t.advanced.keyType.trigger}>
                      <TabsTrigger value="ed25519">{"ed25519"}</TabsTrigger>
                      <TabsTrigger value="secp256k1">{"secp256k1"}</TabsTrigger>
                    </TabsList>
                    <TabsContent value="ed25519" className="mt-0 text-xs">
                      {t.advanced.keyType.ed25519}
                    </TabsContent>
                    <TabsContent value="secp256k1" className="mt-0 text-xs">
                      {richFormat(t.advanced.keyType.secp256k1, { env: "CASCET_KEY_ALGO=secp256k1" }, { code: inlineCode })}
                    </TabsContent>
                  </Tabs>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="decimals">
                <AccordionTrigger className="text-sm">
                  <TriggerText label={t.advanced.decimals.trigger} value={v.decimals || t.advanced.values.none} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field id="decimals" label={t.advanced.decimals.label} hint={t.advanced.decimals.hint} error={decimalsOk ? null : t.errors.decimals}>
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
                <AccordionTrigger className="text-sm">
                  <TriggerText label={t.advanced.pins.trigger} value={shared.toolPins.trim() || t.advanced.values.default} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field
                    id="tool-pins"
                    label={t.advanced.pins.label}
                    setting="CASCET_TOOL_PINS"
                    hint={richFormat(t.advanced.pins.hint, { default: DEFAULT_TOOL_PINS, flag: ACCEPT_FLAG }, { code: inlineCode })}
                    error={pinsError}
                  >
                    {(a) => (
                      <Input
                        id="tool-pins"
                        value={shared.toolPins}
                        onChange={(e) => setOption("toolPins", e.target.value)}
                        placeholder={DEFAULT_TOOL_PINS}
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
                <AccordionTrigger className="text-sm">
                  <TriggerText label={t.advanced.serverName.trigger} value={sanitizeServerName(shared.serverName)} />
                </AccordionTrigger>
                <AccordionContent>
                  <Field id="server-name" label={t.advanced.serverName.label} hint={format(t.advanced.serverName.hint, { name: sanitizeServerName(shared.serverName) })}>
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
                <AccordionTrigger className="text-sm">
                  <TriggerText
                    label={t.advanced.optOuts.trigger}
                    value={optOuts === 0 ? t.advanced.values.none : format(t.advanced.values.countOn, { count: optOuts })}
                  />
                </AccordionTrigger>
                <AccordionContent className="space-y-3">
                  <p className="text-xs">{t.advanced.optOuts.intro}</p>
                  <OptOut
                    id="opt-any-seller"
                    pressed={shared.allowAnySeller}
                    needed={sellerOverrideNeeded}
                    onToggle={() => setOption("allowAnySeller", !shared.allowAnySeller)}
                    label={t.advanced.optOuts.anySeller.label}
                    envVar="CASCET_ALLOW_ANY_SELLER=1"
                    warning={t.advanced.optOuts.anySeller.warning}
                    notNeeded={t.advanced.optOuts.anySeller.notNeeded}
                  />
                  <OptOut
                    id="opt-unlimited"
                    pressed={shared.allowUnlimitedBudget}
                    needed={budgetOverrideNeeded}
                    onToggle={() => setOption("allowUnlimitedBudget", !shared.allowUnlimitedBudget)}
                    label={t.advanced.optOuts.unlimited.label}
                    envVar="CASCET_ALLOW_UNLIMITED_BUDGET=1"
                    warning={t.advanced.optOuts.unlimited.warning}
                    notNeeded={t.advanced.optOuts.unlimited.notNeeded}
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </CardContent>
        </Card>
      </div>

      {/* The output: first below lg (the command is near the top on a phone), the sticky right column from lg. */}
      <div className="order-first min-w-0 lg:sticky lg:top-20 lg:order-none lg:self-start">{setupCard}</div>
    </div>
  );
}

/** The registry gateway behind the first tab: names from the dictionary, prices read on the server. */
function ListedGateway({ gateway, quote, t }: { gateway: Gateway; quote: GatewayQuote | null; t: ConnectText }) {
  const { lang } = useI18n();
  const testnet = gateway.network === "casper:casper-test";
  const name = gateway.id === PUBLIC_TEST_GATEWAY.id ? t.names.publicTestName : gateway.name;
  return (
    <div className="space-y-2 rounded-lg border border-border bg-background/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{name}</p>
        <span className="flex items-center gap-1.5 font-mono text-[11px] text-primary">
          <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          {networkName(gateway.network, t)}
        </span>
      </div>
      <p className="text-muted-foreground">
        {format(testnet ? t.gateway.listed.runByTestnet : t.gateway.listed.runBy, { operator: gateway.operator, network: networkName(gateway.network, t) })}
      </p>
      <p>
        <code className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{gateway.mcpUrl}</code>
      </p>
      <p className="text-muted-foreground">
        {pricesLine(quote, t, lang)}{" "}
        <Link href={localizedHref(lang, `/tools#${gateway.id}`)} className="font-medium text-primary underline-offset-4 hover:underline">
          {t.gateway.listed.seeTools}
        </Link>
      </p>
      <p className="text-muted-foreground">
        {t.gateway.listed.filled}{" "}
        {/* An in-page anchor: a plain link, so the browser scrolls to the setup. */}
        <a href="#setup-title" className="font-medium text-primary underline-offset-4 hover:underline">
          {t.gateway.listed.skip}
        </a>
      </p>
    </div>
  );
}

function Small({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-snug text-muted-foreground">{children}</p>;
}

/** Props a Field hands to its control: the hint or error it describes, and whether it is invalid. */
interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

/**
 * The old Field pattern: a Label, the control, then a hint or an error (with aria-describedby). `setting` is the
 * env var the field writes, shown small. `errorIsProgram`: the error is the key parser's own English text.
 */
function Field({
  id,
  label,
  setting,
  hint,
  error,
  errorIsProgram = false,
  children,
}: {
  id: string;
  label: React.ReactNode;
  setting?: string;
  hint?: React.ReactNode;
  error?: string | null;
  errorIsProgram?: boolean;
  children: (a: FieldA11y) => React.ReactNode;
}) {
  const described = [setting && `${id}-setting`, error ? `${id}-error` : hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  const errorLine = error ? (
    <p id={`${id}-error`} className="text-xs text-destructive" lang={errorIsProgram ? "en" : undefined}>
      {error}
    </p>
  ) : null;
  const hintLine =
    !error && hint ? (
      <p id={`${id}-hint`} className="text-xs leading-snug text-muted-foreground">
        {hint}
      </p>
    ) : null;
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
      {errorLine}
      {hintLine}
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
  t,
}: {
  id: string;
  label: string;
  setting: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  result: AmountResult | null;
  usd: string | null;
  placeholder: string;
  t: ConnectText;
}) {
  const hint = result?.ok
    ? [usd && `≈ $${usd}`, format(t.limits.writtenAs, { raw: result.raw })].filter(Boolean).join(" · ")
    : format(t.limits.example, { unit, example: placeholder });
  return (
    <Field
      id={id}
      label={
        <>
          {label}
          <span className="sr-only">{format(t.limits.unitSr, { unit })}</span>
        </>
      }
      setting={setting}
      hint={hint}
      error={result && !result.ok ? amountErrorText(result, t) : null}
    >
      {(a) => (
        <div className="relative">
          <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" placeholder={placeholder} className="pr-20" {...a} />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-xs text-muted-foreground">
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
function Note({ variant = "default", title, children }: { variant?: "default" | "warning" | "destructive" | "success"; title?: string; children: React.ReactNode }) {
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

function WarningNote({ warning, t }: { warning: ConnectWarning; t: ConnectText }) {
  return <Note variant={WARNING_VARIANT[warning.level]}>{warningText(warning, t, DEFAULT_TOOL_PINS)}</Note>;
}

/** One explicit opt-out: a toggle button whose label never changes (aria-pressed says whether it is on). */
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
    <div className="space-y-2 rounded-md border border-border px-3 py-2">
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
          className={cn(
            "h-auto gap-1.5 whitespace-normal py-1.5",
            active && "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:text-destructive-foreground",
          )}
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
