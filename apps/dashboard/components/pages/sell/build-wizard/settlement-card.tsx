"use client";

import { DEFAULT_SELF_HOSTED_FACILITATOR_URL } from "@cascet/core";
import { richFormat } from "@/components/i18n/rich-format";
import { ExternalLink } from "@/components/shared/links";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { SETUP_EXAMPLES } from "@/lib/sell/setup";
import { HOSTED_FACILITATOR_HOST } from "@/lib/sell/setup-commands";
import { ONCHAIN_DOC_URL } from "@/lib/site/constants";
import { Field } from "./field";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading, inlineCode, strongText } from "./wizard-parts";

export interface SettlementCardProps {
  t: SellDictionary["wizard"];
  /** How the page names the token of each setup: CX402 (self-hosted) and the official test Wrapped CSPR (hosted). */
  tokens: { selfHosted: string; hosted: string };
  wizard: BuildWizardModel;
}

/**
 * Who settles the payments and in which token. Only setups that actually settle are offered (M03 / M40), with
 * their tokens in lib/sell/setup.ts: the hosted facilitator sends the CEP-3009 `value` argument; CX402, CasCet's
 * test token, expects `amount`, so it only settles through the self-hosted facilitator.
 */
export function SettlementCard({ t, tokens, wizard }: SettlementCardProps) {
  const { form, set, errorFor, chooseSettlement, rates, liveRate, liveRateDate } = wizard;
  return (
    <Card>
      <CardHeader>
        <CardHeading>{t.settle.title}</CardHeading>
        <CardDescription>{t.settle.lead}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={form.settlement} onValueChange={chooseSettlement}>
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
            <p>{richFormat(t.settle.selfHosted1, { token: tokens.selfHosted }, { code: inlineCode })}</p>
            <p>
              {richFormat(t.settle.selfHosted2, { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL }, {
                code: inlineCode,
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
                code: inlineCode,
              })}
            </p>
          </TabsContent>
        </Tabs>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="asset-hash" label={t.settle.assetHash} hint={t.settle.assetHashHint} error={errorFor("asset-hash")}>
            {(a) => (
              <Input
                id="asset-hash"
                value={form.assetPackageHash}
                onChange={(e) => set("assetPackageHash", e.target.value)}
                placeholder={SETUP_EXAMPLES.assetHash}
                spellCheck={false}
                className="font-mono text-xs"
                {...a}
              />
            )}
          </Field>
          <Field id="asset-name" label={t.settle.assetName} hint={t.settle.assetNameHint} error={errorFor("asset-name")}>
            {(a) => <Input id="asset-name" value={form.assetName} onChange={(e) => set("assetName", e.target.value)} {...a} />}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field id="asset-symbol" label={t.settle.symbol} error={errorFor("asset-symbol")}>
            {(a) => <Input id="asset-symbol" value={form.assetSymbol} onChange={(e) => set("assetSymbol", e.target.value)} {...a} />}
          </Field>
          <Field id="asset-decimals" label={t.settle.decimals} error={errorFor("asset-decimals")}>
            {(a) => (
              <Input id="asset-decimals" value={form.assetDecimals} onChange={(e) => set("assetDecimals", e.target.value)} inputMode="numeric" {...a} />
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
                <> {richFormat(t.settle.rateLive, { rate: liveRate, date: liveRateDate }, { strong: strongText })}</>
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
              value={form.tokensPerUsd}
              onChange={(e) => set("tokensPerUsd", e.target.value)}
              inputMode="decimal"
              placeholder={format(t.settle.rateExample, { rate: SETUP_EXAMPLES.rate })}
              className="sm:max-w-[12rem]"
              {...a}
            />
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="fac-url" label={t.settle.facilitatorUrl} error={errorFor("fac-url")}>
            {(a) => <Input id="fac-url" value={form.facilitatorUrl} onChange={(e) => set("facilitatorUrl", e.target.value)} spellCheck={false} {...a} />}
          </Field>
          <Field
            id="fac-key"
            label={t.settle.facilitatorToken}
            hint={form.settlement === "hosted" ? t.settle.facilitatorTokenHostedHint : t.settle.facilitatorTokenOtherHint}
            error={errorFor("fac-key")}
          >
            {(a) => (
              <Input
                id="fac-key"
                value={form.facilitatorApiKey}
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
  );
}
