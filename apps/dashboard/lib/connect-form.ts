/**
 * The /connect setup form as data. What the visitor typed goes in (the values of the chosen gateway tab, the
 * settings every gateway shares, the network and the seller-key conversions); everything the page shows comes
 * out: parsed sellers and tokens, errors, what is still missing, the ConnectSettings once nothing blocks, the
 * warnings, and the state of each of the five setup steps. Pure and unit-tested: the stepper
 * (components/pages/connect/setup-stepper) keeps the React state and words the result with the dictionary.
 * lib/connect-config.ts stays the one source of the settings, the commands and the warnings.
 */
import { checkGatewayUrl, parseAssetInput, parsePayeeInput, type AssetInput, type GatewayUrlCheck, type KeyConversion, type PayeeInput } from "./casper/keys";
import {
  allowedPayToOf,
  CONNECT_NETWORKS,
  connectWarnings,
  DEFAULT_KEY_PATH,
  knownToken,
  limitHints,
  needsBudgetOverride,
  needsSellerOverride,
  sellerRow,
  tokensToRaw,
  type AmountResult,
  type ConnectNetwork,
  type ConnectSettings,
  type ConnectWarning,
  type ConnectWarningCode,
  type GatewayQuote,
  type LimitValues,
  type SellerRow,
} from "./connect-config";

/** The settings that do not depend on the gateway. */
export interface SharedSettings {
  keyPath: string;
  keyAlgorithm: "ed25519" | "secp256k1";
  toolPins: string;
  serverName: string;
  allowAnySeller: boolean;
  allowUnlimitedBudget: boolean;
}

export const INITIAL_SHARED: Readonly<SharedSettings> = {
  keyPath: DEFAULT_KEY_PATH,
  keyAlgorithm: "ed25519",
  toolPins: "",
  serverName: "cascet",
  allowAnySeller: false,
  allowUnlimitedBudget: false,
};

/** The five steps of the setup, in order (design-v5.md §9 /connect). */
export const CONNECT_STEPS = ["gateway", "key", "limits", "tokens", "client"] as const;
export type ConnectStepId = (typeof CONNECT_STEPS)[number];

/** The three outputs of the setup: a `claude mcp add` line, an MCP config (JSON) and a shell command. */
export const SETUP_OUTPUTS = ["claude", "json", "shell"] as const;
export type SetupOutput = (typeof SETUP_OUTPUTS)[number];

export const isSetupOutput = (value: string): value is SetupOutput => (SETUP_OUTPUTS as readonly string[]).includes(value);
export const isConnectStep = (value: string): value is ConnectStepId => (CONNECT_STEPS as readonly string[]).includes(value);

/** A field that still blocks the setup. */
export type MissingField = "gatewayUrl" | "keyFile" | "sellers" | "sellersConverting" | "perCall" | "perSession" | "tokens" | "decimals" | "pins";

/** The step that holds each field. */
export const FIELD_STEP: Readonly<Record<MissingField, ConnectStepId>> = {
  gatewayUrl: "gateway",
  keyFile: "key",
  sellers: "limits",
  sellersConverting: "limits",
  perCall: "limits",
  perSession: "limits",
  tokens: "tokens",
  decimals: "tokens",
  pins: "client",
};

/** The step where a warning is fixed. */
export const WARNING_STEP: Readonly<Record<ConnectWarningCode, ConnectStepId>> = {
  noSellers: "limits",
  noSellersOptedOut: "limits",
  noTokens: "tokens",
  noTokensOptedOut: "tokens",
  noLimit: "limits",
  noLimitOptedOut: "limits",
  perCallOverSession: "limits",
  sessionPerToken: "tokens",
  sessionAnyToken: "tokens",
  mainnet: "gateway",
  localHttp: "gateway",
  jsonKeyPath: "key",
  keyPathRelative: "key",
  pinPathRelative: "client",
};

/** The entries of a list field: one per line or comma, trimmed, without repeats. */
export const splitList = (text: string): string[] => [...new Set(text.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];

export interface SellerEntry {
  input: string;
  parsed: PayeeInput;
}

export const sellerEntries = (text: string): SellerEntry[] => splitList(text).map((input) => ({ input, parsed: parsePayeeInput(input) }));

/** The public keys among the seller entries: the browser converts them to account hashes. */
export const sellerPublicKeys = (entries: readonly SellerEntry[]): string[] =>
  entries.flatMap((e) => (e.parsed.kind === "public-key" ? [e.parsed.publicKey] : []));

export interface AssetRow {
  input: string;
  parsed: AssetInput;
}

export interface ConnectFormInput {
  /** The per-gateway fields of the chosen gateway tab. */
  values: LimitValues;
  shared: SharedSettings;
  network: ConnectNetwork;
  /** Conversions of the seller public keys (lib/use-account-hashes.ts), by lower-case key. */
  conversions: ReadonlyMap<string, KeyConversion>;
}

export interface ConnectForm {
  /** The gateway URL check, or null while the field is empty. */
  gateway: GatewayUrlCheck | null;
  /** "required" when empty; the URL checker's own (English) text when the URL is not usable. */
  gatewayError: string | null;
  sellerRows: SellerRow[];
  /** The first unusable seller line's error: CONTRACT_SELLER_ERROR or the key parser's own (English) text. */
  sellersError: string | null;
  sellersPending: boolean;
  allowedPayTo: string[];
  assetRows: AssetRow[];
  /** "<line>: <reason>" for the first unusable token line (program text). */
  assetsError: string | null;
  allowedAssets: string[];
  /** Allowed tokens this site knows on the other network: no payment on this one can use them. */
  otherNetworkAssets: string[];
  decimalsOk: boolean;
  /** The decimals the limits are converted with (9 while the field is not a valid value). */
  decimals: number;
  perCall: AmountResult | null;
  session: AmountResult | null;
  perCallRaw: string | null;
  sessionRaw: string | null;
  keyError: "required" | "oneLine" | null;
  pinsError: "oneLine" | null;
  /** cascet connect refuses to start without sellers, tokens and both limits, unless their opt-out is on. */
  missingSellers: boolean;
  missingAssets: boolean;
  missingLimits: boolean;
  /** What still blocks the setup, in step order, without repeats. */
  blocking: MissingField[];
  /** The settings once nothing blocks; null until then. */
  settings: ConnectSettings | null;
  /** connectWarnings() of the settings (empty while something blocks). */
  warnings: ConnectWarning[];
  sellerOverrideNeeded: boolean;
  budgetOverrideNeeded: boolean;
  /** The opt-outs that are on and in effect. */
  optOuts: number;
}

/** The whole form from its inputs. The rules are the ones `cascet connect` applies when it starts. */
export function deriveConnectForm({ values: v, shared, network, conversions }: ConnectFormInput): ConnectForm {
  const gateway = v.gatewayUrl.trim() ? checkGatewayUrl(v.gatewayUrl) : null;
  const gatewayError = !v.gatewayUrl.trim() ? "required" : gateway && !gateway.ok ? gateway.error : null;

  const sellerRows = sellerEntries(v.sellers).map(({ input, parsed }) =>
    sellerRow(input, parsed, parsed.kind === "public-key" ? conversions.get(parsed.publicKey) : undefined),
  );
  const sellersError = sellerRows.find((r) => r.error)?.error ?? null;
  const sellersPending = sellerRows.some((r) => r.pending);
  const allowedPayTo = allowedPayToOf(sellerRows);

  const assetRows: AssetRow[] = splitList(v.assets).map((input) => ({ input, parsed: parseAssetInput(input) }));
  const bad = assetRows.find((r) => !r.parsed.ok);
  const assetsError = bad && !bad.parsed.ok ? `${bad.input}: ${bad.parsed.reason}` : null;
  const allowedAssets = [...new Set(assetRows.flatMap((r) => (r.parsed.ok ? [r.parsed.hash] : [])))];
  const otherNetworkAssets = allowedAssets.filter((hash) => {
    const known = knownToken(hash);
    return known !== null && known.network !== CONNECT_NETWORKS[network].id;
  });

  const decimalsOk = /^\d{1,2}$/.test(v.decimals) && Number(v.decimals) <= 18;
  const decimals = decimalsOk ? Number(v.decimals) : 9;
  const perCall = v.perCall.trim() ? tokensToRaw(v.perCall, decimals) : null;
  const session = v.session.trim() ? tokensToRaw(v.session, decimals) : null;
  const perCallRaw = perCall?.ok ? perCall.raw : null;
  const sessionRaw = session?.ok ? session.raw : null;

  const keyError = !shared.keyPath.trim() ? "required" : /[\r\n]/.test(shared.keyPath) ? "oneLine" : null;
  const pinsError = /[\r\n]/.test(shared.toolPins) ? "oneLine" : null;

  const missingSellers = !shared.allowAnySeller && sellerRows.length === 0;
  const missingAssets = !shared.allowAnySeller && assetRows.length === 0;
  const missingLimits = !shared.allowUnlimitedBudget && (!perCall || !session);
  const amountBlocks = (result: AmountResult | null) => (result ? !result.ok : !shared.allowUnlimitedBudget);
  const blocking = [
    ...new Set<MissingField>(
      (
        [
          gatewayError !== null && "gatewayUrl",
          keyError !== null && "keyFile",
          (sellersError !== null || missingSellers) && "sellers",
          sellersPending && "sellersConverting",
          amountBlocks(perCall) && "perCall",
          amountBlocks(session) && "perSession",
          (assetsError !== null || missingAssets) && "tokens",
          !decimalsOk && "decimals",
          pinsError !== null && "pins",
        ] as const
      ).filter((x): x is MissingField => x !== false),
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
  const sellerOverrideNeeded = needsSellerOverride({ allowedPayTo, allowedAssets });
  const budgetOverrideNeeded = needsBudgetOverride({ maxPerCallRaw: perCallRaw, maxSessionRaw: sessionRaw });
  const optOuts = [shared.allowAnySeller && sellerOverrideNeeded, shared.allowUnlimitedBudget && budgetOverrideNeeded].filter(Boolean).length;

  return {
    gateway,
    gatewayError,
    sellerRows,
    sellersError,
    sellersPending,
    allowedPayTo,
    assetRows,
    assetsError,
    allowedAssets,
    otherNetworkAssets,
    decimalsOk,
    decimals,
    perCall,
    session,
    perCallRaw,
    sessionRaw,
    keyError,
    pinsError,
    missingSellers,
    missingAssets,
    missingLimits,
    blocking,
    settings,
    warnings,
    sellerOverrideNeeded,
    budgetOverrideNeeded,
    optOuts,
  };
}

/** The warnings the page lists for an output: those of the page, plus those of that output alone. */
export const warningsFor = (form: ConnectForm, output: SetupOutput): ConnectWarning[] =>
  form.warnings.filter((w) => !w.output || w.output === output);

/** ready: nothing to do. warning: usable, but read the note. pending: a seller key is still converting. missing: blocks the setup. */
export type StepState = "ready" | "warning" | "pending" | "missing";

const RANK: Readonly<Record<StepState, number>> = { ready: 0, warning: 1, pending: 2, missing: 3 };

export interface StepStateContext {
  /** The output the visitor looks at: the JSON's key-path warning only matters there. */
  output: SetupOutput;
  /** A link filled in fields that the visitor has not checked yet. */
  prefillUnchecked: boolean;
  /** The live prices of the chosen gateway, when it is listed: a token it does not take, or other decimals, is a warning. */
  quote: GatewayQuote | null;
}

/** The state of each step, for the step list: the worst of its missing fields and warnings. Info-level notes do not count. */
export function stepStates(form: ConnectForm, { output, prefillUnchecked, quote }: StepStateContext): Record<ConnectStepId, StepState> {
  const states = Object.fromEntries(CONNECT_STEPS.map((step) => [step, "ready"])) as Record<ConnectStepId, StepState>;
  const raise = (step: ConnectStepId, state: StepState) => {
    if (RANK[state] > RANK[states[step]]) states[step] = state;
  };
  for (const w of warningsFor(form, output)) if (w.level !== "info") raise(WARNING_STEP[w.code], "warning");
  if (prefillUnchecked) raise("gateway", "warning");
  if (form.otherNetworkAssets.length > 0) raise("tokens", "warning");
  const hints = limitHints(quote, form.allowedAssets, form.decimals, form.perCallRaw, form.sessionRaw);
  if (hints.tokens || hints.decimals) raise("tokens", "warning");
  for (const field of form.blocking) raise(FIELD_STEP[field], field === "sellersConverting" ? "pending" : "missing");
  return states;
}

/** The step after `step`, or null after the last one. */
export function nextStep(step: ConnectStepId): ConnectStepId | null {
  return CONNECT_STEPS[CONNECT_STEPS.indexOf(step) + 1] ?? null;
}

/** The step before `step`, or null before the first one. */
export function previousStep(step: ConnectStepId): ConnectStepId | null {
  const i = CONNECT_STEPS.indexOf(step);
  return i > 0 ? CONNECT_STEPS[i - 1]! : null;
}

/** The input id of each field, for "go to" links that put the cursor in it. */
export const FIELD_INPUT_ID: Readonly<Record<MissingField, string>> = {
  gatewayUrl: "gateway-url",
  keyFile: "key-path",
  sellers: "sellers",
  sellersConverting: "sellers",
  perCall: "per-call",
  perSession: "session",
  tokens: "assets",
  decimals: "decimals",
  pins: "tool-pins",
};

/**
 * The control a warning's "go to" link puts the cursor in: the field to fill in, or the opt-out switch that
 * caused it (both under the Limits step's Advanced). Null: the step itself (mainnet is a choice, not a field).
 */
export const WARNING_INPUT_ID: Readonly<Record<ConnectWarningCode, string | null>> = {
  noSellers: "sellers",
  noSellersOptedOut: "opt-any-seller",
  noTokens: "assets",
  noTokensOptedOut: "assets",
  noLimit: "per-call",
  noLimitOptedOut: "opt-unlimited",
  perCallOverSession: "per-call",
  sessionPerToken: "assets",
  sessionAnyToken: "assets",
  mainnet: null,
  localHttp: "gateway-url",
  jsonKeyPath: "key-path",
  keyPathRelative: "key-path",
  pinPathRelative: "tool-pins",
};
