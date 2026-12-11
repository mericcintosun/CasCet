"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowUpRight, Plus, TriangleAlert } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CONTRACT_SELLER_ERROR } from "@/lib/connect/config";
import { knownToken } from "@/lib/connect/names";
import { joinList, knownTokenLabel, prefillFieldNames, tokenLabel, type ConnectText } from "@/lib/connect/text";
import type { TokenSuggestion } from "@/lib/connect/tokens";
import { getGateway } from "@/lib/gateways/registry";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { cn, shortHex } from "@/lib/utils";
import { Field, FIELD_EDGE, RADIO_CARD, RadioCardText } from "./field";
import { ASSET_PLACEHOLDER, GATEWAY_URL_PLACEHOLDER, SELLER_PLACEHOLDER } from "./program-text";
import { SellerList, sellerErrorText } from "./seller-list";
import type { ConnectFormState } from "./use-connect-form";

const linkClass =
  "inline-flex items-center gap-0.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export interface WherePartProps {
  f: ConnectFormState;
  t: ConnectText;
  suggestions: readonly TokenSuggestion[];
}

/**
 * Part 1, where the agent may pay: the public test gateway (filled in, one plain line about it) or another gateway
 * a seller named, with its address, its seller accounts and its token. A link that filled in fields shows its
 * warning here until the visitor confirms them.
 */
export function WherePart({ f, t, suggestions }: WherePartProps) {
  const { lang } = useI18n();
  const { prefill, preset } = f.start;
  const listed = getGateway(preset.gatewayId);
  const mainnet = f.network === "mainnet";

  return (
    <div className="space-y-5">
      {f.prefillUnchecked && (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <p className="mb-1 font-medium leading-snug tracking-tight">{t.gateway.prefill.title}</p>
          <AlertDescription className="space-y-3">
            <p className="text-pretty">
              {format(t.gateway.prefill.body, {
                fields: joinList(prefillFieldNames(prefill.appliedFields, { sellers: prefill.sellers.length, assets: prefill.assets.length }, t), t),
              })}
              {prefill.requestedMainnet && ` ${t.gateway.prefill.mainnet}`}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={f.confirmPrefill}>
              {t.gateway.prefill.confirm}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!mainnet && (
        <ToggleGroup
          type="single"
          variant="outline"
          value={f.gatewayTab}
          onValueChange={(v) => v && f.setGatewayTab(v === "other" ? "other" : "listed")}
          aria-label={t.steps.where.choiceLabel}
          className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2"
        >
          <ToggleGroupItem value="listed" className={RADIO_CARD}>
            <RadioCardText title={t.names.publicTestTab} line={t.gateway.listedLine} />
          </ToggleGroupItem>
          <ToggleGroupItem value="other" className={RADIO_CARD}>
            <RadioCardText title={t.gateway.tabOther} line={t.gateway.otherLine} />
          </ToggleGroupItem>
        </ToggleGroup>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={f.usingListed ? "listed" : "other"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { duration: DURATION.short, ease: EASE.out } }}
          exit={{ opacity: 0, y: -4, transition: { duration: DURATION.micro, ease: EASE.standard } }}
        >
          {f.usingListed && listed ? (
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              {t.gateway.listed.about}{" "}
              <Link href={localizedHref(lang, `/tools#${listed.id}`)} className={linkClass}>
                {t.gateway.listed.seeTools}
                <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </p>
          ) : (
            <OtherGateway f={f} t={t} suggestions={suggestions} />
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

/** "Another gateway": its address, who the agent may pay there and in which token. */
function OtherGateway({ f, t, suggestions }: WherePartProps) {
  const { form } = f;
  const addable = suggestions.filter((s) => !form.allowedAssets.includes(s.hash));
  const addAsset = (hash: string) => f.setValue("assets", [f.values.assets.trim(), hash].filter(Boolean).join("\n"));

  return (
    <div className="space-y-5">
      <Field id="gateway-url" label={t.gateway.url.label} hint={t.gateway.url.hint} error={f.values.gatewayUrl.trim() ? form.gatewayError : null} errorIsProgram>
        {(a) => (
          <Input
            id="gateway-url"
            value={f.values.gatewayUrl}
            onChange={(e) => f.setValue("gatewayUrl", e.target.value)}
            placeholder={GATEWAY_URL_PLACEHOLDER}
            inputMode="url"
            spellCheck={false}
            autoComplete="off"
            className={cn("h-10 font-mono text-xs", FIELD_EDGE)}
            {...a}
          />
        )}
      </Field>

      <div className="space-y-2.5">
        <Field
          id="sellers"
          label={t.limits.sellers.label}
          hint={t.limits.sellers.hint}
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
              className={cn("min-h-[64px] font-mono text-xs", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>
        <SellerList rows={form.sellerRows} onRetry={f.retryConversions} t={t} />
      </div>

      <div className="space-y-2.5">
        <Field id="assets" label={t.limits.tokens.label} hint={t.limits.tokens.hint} error={form.assetsError} errorIsProgram>
          {(a) => (
            <Textarea
              id="assets"
              value={f.values.assets}
              onChange={(e) => f.setValue("assets", e.target.value)}
              placeholder={ASSET_PLACEHOLDER}
              spellCheck={false}
              autoComplete="off"
              rows={2}
              className={cn("min-h-[64px] font-mono text-xs", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>
        {form.allowedAssets.length > 0 && (
          <ul className="space-y-1.5" aria-label={t.limits.tokens.label}>
            {form.allowedAssets.map((hash) => {
              const known = knownToken(hash);
              const elsewhere = form.otherNetworkAssets.includes(hash);
              return (
                <li key={hash} className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant={known?.issuer === "official" ? "success" : "secondary"}>{knownTokenLabel(known, t)}</Badge>
                  <code lang="en" className="font-mono text-muted-foreground" title={hash}>
                    {shortHex(hash, 8, 6)}
                  </code>
                  {elsewhere && <span className="text-warning">{t.limits.tokens.otherNetwork}</span>}
                </li>
              );
            })}
          </ul>
        )}
        {addable.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {addable.map((s) => (
              <Button key={s.hash} type="button" size="sm" variant="outline" onClick={() => addAsset(s.hash)}>
                <Plus aria-hidden className="h-3.5 w-3.5" />
                {format(t.limits.tokens.add, { label: tokenLabel(s.label, t) })}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
