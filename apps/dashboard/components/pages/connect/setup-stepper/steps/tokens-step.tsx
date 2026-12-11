"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { rich } from "@/components/i18n/rich";
import { richFormat } from "@/components/i18n/rich-format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONNECT_NETWORKS, knownToken, type ConnectNetwork } from "@/lib/connect-config";
import { knownTokenLabel, limitHintTexts, networkName, tokenLabel, type ConnectText } from "@/lib/connect-text";
import type { TokenSuggestion } from "@/lib/connect-tokens";
import { format } from "@/lib/i18n/format";
import { shortHex } from "@/lib/utils";
import { AdvancedSection, Field, inlineCode, Note } from "../field";
import { ASSET_PLACEHOLDER } from "../program-text";
import type { ConnectFormState } from "../use-connect-form";

/** Step 4: the tokens the agent may pay in, the official token one click away, and the decimals under Advanced. */
export function TokensStep({
  f,
  t,
  suggestions,
  focusId,
}: {
  f: ConnectFormState;
  t: ConnectText;
  suggestions: Readonly<Record<ConnectNetwork, readonly TokenSuggestion[]>>;
  focusId: string | null;
}) {
  const { lang } = useI18n();
  const { form } = f;
  const [advanced, setAdvanced] = React.useState(!form.decimalsOk || focusId === "decimals");
  const hints = limitHintTexts(f.quote, form.allowedAssets, form.decimals, form.perCallRaw, form.sessionRaw, t, lang);
  const tokenHints = suggestions[f.network].filter((s) => !form.allowedAssets.includes(s.hash));
  const addAsset = (hash: string) => f.setValue("assets", [f.values.assets.trim(), hash].filter(Boolean).join("\n"));

  React.useEffect(() => {
    if (focusId === "decimals") setAdvanced(true);
  }, [focusId]);

  return (
    <div className="space-y-7">
      <div className="space-y-2.5">
        <Field
          id="assets"
          label={t.limits.tokens.label}
          setting="CASCET_ALLOWED_ASSETS"
          hint={rich(t.limits.tokens.hint, { code: inlineCode })}
          error={form.assetsError}
          errorIsProgram
        >
          {(a) => (
            <Textarea
              id="assets"
              value={f.values.assets}
              onChange={(e) => f.setValue("assets", e.target.value)}
              placeholder={ASSET_PLACEHOLDER}
              spellCheck={false}
              autoComplete="off"
              rows={2}
              className="min-h-[64px] font-mono text-xs"
              {...a}
            />
          )}
        </Field>
        {form.allowedAssets.length > 0 && (
          <ul className="space-y-1.5" aria-label={t.limits.tokens.label}>
            {form.allowedAssets.map((hash) => {
              const known = knownToken(hash);
              const elsewhere = known && known.network !== CONNECT_NETWORKS[f.network].id;
              return (
                <li key={hash} className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant={known?.issuer === "official" ? "success" : "secondary"}>{knownTokenLabel(known, t)}</Badge>
                  <code lang="en" className="font-mono text-muted-foreground" title={hash}>
                    {shortHex(hash, 8, 6)}
                  </code>
                  {elsewhere && (
                    <span className="text-warning">
                      {format(t.limits.tokens.otherNetwork, { tokenNetwork: networkName(known.network, t), network: networkName(f.network, t) })}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {tokenHints.map((s) => (
        <div key={s.hash} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
          <div className="min-w-0 space-y-1.5">
            <p className="text-pretty">
              {richFormat(
                s.note ? t.limits.tokens.suggestWithNote : t.limits.tokens.suggest,
                { network: networkName(f.network, t), label: tokenLabel(s.label, t), note: t.limits.tokens.mainnetNote },
                { strong: (x) => <span className="font-medium text-foreground">{x}</span> },
              )}
            </p>
            <code lang="en" className="block font-mono [overflow-wrap:anywhere]">
              {s.hash}
            </code>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addAsset(s.hash)}
            aria-label={format(t.limits.tokens.addAria, { label: tokenLabel(s.label, t) })}
          >
            <Plus aria-hidden className="h-3.5 w-3.5" />
            {t.limits.tokens.add}
          </Button>
        </div>
      ))}
      {hints.tokens && <Note variant="warning">{hints.tokens}</Note>}
      {hints.decimals && <Note variant="warning">{hints.decimals}</Note>}

      <AdvancedSection label={t.advanced.title} value={`${t.advanced.decimals.trigger}: ${f.values.decimals || t.advanced.values.none}`} open={advanced} onOpenChange={setAdvanced}>
        <Field id="decimals" label={t.advanced.decimals.label} hint={t.advanced.decimals.hint} error={form.decimalsOk ? null : t.errors.decimals}>
          {(a) => (
            <Input
              id="decimals"
              value={f.values.decimals}
              onChange={(e) => f.setValue("decimals", e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              className="h-10 max-w-[8rem] font-mono"
              {...a}
            />
          )}
        </Field>
      </AdvancedSection>
    </div>
  );
}
