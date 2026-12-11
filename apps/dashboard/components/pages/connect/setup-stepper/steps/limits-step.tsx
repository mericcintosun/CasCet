"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { rich } from "@/components/i18n/rich";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_SELLER_ERROR, knownToken } from "@/lib/connect-config";
import { limitHintTexts, type ConnectText } from "@/lib/connect-text";
import { format } from "@/lib/i18n/format";
import { limitCoverage, type QuoteTools } from "@/lib/limit-coverage";
import { AdvancedSection, AmountField, Field, inlineCode, Note, Small } from "../field";
import { SELLER_PLACEHOLDER } from "../program-text";
import type { JumpTo } from "../setup-status";
import type { ConnectFormState } from "../use-connect-form";
import { OptOuts } from "./opt-outs";
import { PriceRuler } from "./price-ruler";
import { SellerList, sellerErrorText } from "./seller-list";

/**
 * Step 3: who the agent may pay and how much, per call and per session. On a listed gateway the per-call limit is
 * drawn against the live prices (PriceRuler). The opt-outs sit under Advanced, as the warnings say.
 */
export function LimitsStep({
  f,
  t,
  quoteTools,
  focusId,
  onJump,
}: {
  f: ConnectFormState;
  t: ConnectText;
  quoteTools: readonly QuoteTools[];
  focusId: string | null;
  onJump: JumpTo;
}) {
  const { lang } = useI18n();
  const { form } = f;
  const [advanced, setAdvanced] = React.useState(f.shared.allowAnySeller || f.shared.allowUnlimitedBudget);
  const named = form.allowedAssets.length === 1 ? knownToken(form.allowedAssets[0]!) : null;
  const unit = named?.symbol ?? t.limits.unitTokens;
  const hints = limitHintTexts(f.quote, form.allowedAssets, form.decimals, form.perCallRaw, form.sessionRaw, t, lang);
  const tools = f.quote ? (quoteTools.find((q) => q.gatewayId === f.quote!.gatewayId) ?? null) : null;
  const coverage = limitCoverage(f.quote, tools, form.allowedAssets, form.decimals, form.perCallRaw, form.sessionRaw);

  // A "go to" link to an opt-out field opens Advanced first.
  React.useEffect(() => {
    if (focusId?.startsWith("opt-")) setAdvanced(true);
  }, [focusId]);

  return (
    <div className="space-y-7">
      <div className="space-y-2.5">
        <Field
          id="sellers"
          label={t.limits.sellers.label}
          setting="CASCET_ALLOWED_PAYTO"
          hint={rich(t.limits.sellers.hint, { code: inlineCode })}
          error={form.sellersError ? sellerErrorText(form.sellersError, t) : null}
          errorIsProgram={form.sellersError !== null && form.sellersError !== CONTRACT_SELLER_ERROR}
        >
          {(a) => (
            <Textarea
              id="sellers"
              value={f.values.sellers}
              onChange={(e) => f.setValue("sellers", e.target.value)}
              placeholder={SELLER_PLACEHOLDER}
              spellCheck={false}
              autoComplete="off"
              rows={2}
              className="min-h-[64px] font-mono text-xs"
              {...a}
            />
          )}
        </Field>
        <SellerList rows={form.sellerRows} onRetry={f.retryConversions} t={t} />
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AmountField
            id="per-call"
            label={t.limits.perCall.label}
            setting="CASCET_MAX_PER_CALL"
            unit={unit}
            value={f.values.perCall}
            onChange={(x) => f.setValue("perCall", x)}
            result={form.perCall}
            usd={hints.perCallUsd}
            placeholder="1"
            t={t}
          />
          <AmountField
            id="session"
            label={t.limits.perSession.label}
            setting="CASCET_MAX_SESSION"
            unit={unit}
            value={f.values.session}
            onChange={(x) => f.setValue("session", x)}
            result={form.session}
            usd={hints.sessionUsd}
            placeholder="60"
            t={t}
          />
        </div>
        <div className="space-y-1">
          <Small>{t.limits.sessionLine}</Small>
          {hints.rate && <Small>{hints.rate}</Small>}
        </div>
        {coverage && (
          <PriceRuler coverage={coverage} perCall={f.values.perCall} onPerCall={(x) => f.setValue("perCall", x)} sessionRaw={form.sessionRaw} t={t} />
        )}
        {hints.perCall && <Note variant={coverage && coverage.passCount === 0 ? "warning" : "default"}>{hints.perCall}</Note>}
        {hints.decimals && (
          <Note
            variant="warning"
            action={
              <Button type="button" variant="link" size="sm" className="h-auto gap-1 p-0 text-xs" onClick={() => onJump("tokens", "decimals")}>
                {format(t.preview.goTo, { step: t.steps.tokens.label })}
                <ArrowRight aria-hidden className="h-3 w-3" />
              </Button>
            }
          >
            {hints.decimals}
          </Note>
        )}
      </div>

      <AdvancedSection
        label={t.advanced.title}
        value={`${t.advanced.optOuts.trigger}: ${form.optOuts === 0 ? t.advanced.values.none : format(t.advanced.values.countOn, { count: form.optOuts })}`}
        open={advanced}
        onOpenChange={setAdvanced}
      >
        <OptOuts f={f} t={t} />
      </AdvancedSection>
    </div>
  );
}
