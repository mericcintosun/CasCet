/**
 * The one-line summary under each step of the /connect step list: what the step holds right now ("Public test
 * gateway", "~/.cascet/agent.pem", "1 WCSPR a call · 60 WCSPR a session"). Pure; words from the dictionary,
 * values from the form. `program` marks a summary that is program text (a host, a path, a hash): lang="en".
 */
import { knownToken, type LimitValues } from "./connect-config";
import type { ConnectForm, ConnectStepId, SharedSettings } from "./connect-form";
import { localNumber, type ConnectText } from "./connect-text";
import type { Lang } from "./i18n/config";
import { format } from "./i18n/format";
import { shortHex } from "./utils";

export interface StepSummary {
  text: string;
  program: boolean;
}

export interface StepSummaryInput {
  /** The listed gateway's card is chosen (its values are the preset's). */
  usingListed: boolean;
  form: Pick<ConnectForm, "gateway" | "allowedAssets" | "perCall" | "session">;
  values: Pick<LimitValues, "perCall" | "session">;
  shared: Pick<SharedSettings, "keyPath" | "keyAlgorithm">;
  /** The name of the chosen output ("Claude Code"), as the page shows it. */
  outputName: string;
}

export function stepSummaries({ usingListed, form, values, shared, outputName }: StepSummaryInput, t: ConnectText, lang: Lang): Record<ConnectStepId, StepSummary> {
  const notSet: StepSummary = { text: t.steps.notSet, program: false };
  const words = (text: string): StepSummary => ({ text, program: false });
  const program = (text: string): StepSummary => ({ text, program: true });

  const host = form.gateway?.ok ? hostOf(form.gateway.url) : null;
  const keyPath = shared.keyPath.trim();
  const assets = form.allowedAssets;
  const named = assets.length === 1 ? knownToken(assets[0]!) : null;
  const unit = named?.symbol ?? t.limits.unitTokens;
  const amount = (ok: boolean, typed: string) => (ok ? `${localNumber(typed.trim(), lang)} ${unit}` : null);
  const perCall = amount(form.perCall?.ok === true, values.perCall);
  const session = amount(form.session?.ok === true, values.session);

  return {
    gateway: usingListed ? words(t.names.publicTestTab) : host ? program(host) : notSet,
    key: keyPath ? program(shared.keyAlgorithm === "secp256k1" ? `${keyPath} · secp256k1` : keyPath) : notSet,
    limits: perCall && session ? words(format(t.steps.limits.summary, { perCall, session })) : notSet,
    tokens:
      assets.length === 0
        ? notSet
        : assets.length > 1
          ? words(format(t.steps.tokens.summaryMany, { count: assets.length }))
          : named
            ? words(named.symbol)
            : program(shortHex(assets[0]!, 6, 4)),
    client: words(outputName),
  };
}

/** The host of a checked gateway URL ("cascet.mericcintosun.com", "localhost:8080"). */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
