"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, TriangleAlert } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { rich } from "@/components/i18n/rich";
import { richFormat } from "@/components/i18n/rich-format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CONNECT_NETWORKS, type GatewayQuote } from "@/lib/connect-config";
import { joinList, networkName, prefillFieldNames, pricesLine, type ConnectText } from "@/lib/connect-text";
import { gatewaysOn, getGateway, type Gateway } from "@/lib/gateways";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils";
import { Field, inlineCode, RADIO_CARD, RadioCardText, Small } from "../field";
import { GATEWAY_URL_PLACEHOLDER } from "../program-text";
import type { ConnectFormState } from "../use-connect-form";

/** The Mainnet choice appears only once Paid tools lists a mainnet gateway; until then the page sets up testnet only. */
const MAINNET_LISTED = gatewaysOn("casper:casper").length > 0;

const linkClass = "font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm";

/**
 * Step 1: which gateway the bridge pays, and on which network. The listed gateway (the preset's) and "Another
 * gateway" are two radio cards; the listed one shows its live prices, read on the server.
 */
export function GatewayStep({ f, t, quotes, onSkip }: { f: ConnectFormState; t: ConnectText; quotes: readonly GatewayQuote[]; onSkip: () => void }) {
  const { lang } = useI18n();
  const { prefill, preset } = f.start;
  const presetGateway = getGateway(preset.gatewayId);
  const presetQuote = quotes.find((q) => q.gatewayId === preset.gatewayId) ?? null;
  const toolsLink = (s: string) => (
    <Link href={localizedHref(lang, "/tools#mainnet")} className={linkClass}>
      {s}
    </Link>
  );

  const urlField = (
    <Field
      id="gateway-url"
      label={t.gateway.url.label}
      hint={t.gateway.url.hint}
      error={f.values.gatewayUrl.trim() ? f.form.gatewayError : null}
      errorIsProgram
    >
      {(a) => (
        <Input
          id="gateway-url"
          value={f.values.gatewayUrl}
          onChange={(e) => f.setValue("gatewayUrl", e.target.value)}
          placeholder={GATEWAY_URL_PLACEHOLDER}
          inputMode="url"
          spellCheck={false}
          autoComplete="off"
          className="h-10 font-mono text-xs"
          {...a}
        />
      )}
    </Field>
  );

  const choice = (
    <div className="space-y-4">
      <ToggleGroup
        type="single"
        variant="outline"
        value={f.gatewayTab}
        onValueChange={(v) => v && f.setGatewayTab(v === "other" ? "other" : "listed")}
        aria-label={t.gateway.tabsLabel}
        className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2"
      >
        <ToggleGroupItem value="listed" className={RADIO_CARD}>
          <RadioCardText
            title={t.names.publicTestTab}
            line={presetGateway ? networkName(presetGateway.network, t) : t.names.testnet}
            detail={pricesLine(presetQuote, t, lang)}
          />
        </ToggleGroupItem>
        <ToggleGroupItem value="other" className={RADIO_CARD}>
          <RadioCardText title={t.gateway.tabOther} line={t.gateway.otherLine} />
        </ToggleGroupItem>
      </ToggleGroup>
      {f.gatewayTab === "listed" && presetGateway ? (
        <ListedGateway gateway={presetGateway} t={t} onSkip={onSkip} />
      ) : (
        urlField
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {f.prefillUnchecked && (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <h4 className="mb-1 font-medium leading-snug tracking-tight">{t.gateway.prefill.title}</h4>
          <AlertDescription className="space-y-3">
            <p>
              {format(t.gateway.prefill.body, {
                fields: joinList(prefillFieldNames(prefill.appliedFields, { sellers: prefill.sellers.length, assets: prefill.assets.length }, t), t),
              })}
              {prefill.requestedMainnet && ` ${MAINNET_LISTED ? t.gateway.prefill.mainnetListed : t.gateway.prefill.mainnetUnlisted}`}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={f.confirmPrefill}>
              {t.gateway.prefill.confirm}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {MAINNET_LISTED ? (
        <div className="space-y-4">
          <p id="network-label" className="text-sm font-medium">
            {t.gateway.network.label}
          </p>
          <ToggleGroup
            type="single"
            value={f.network}
            onValueChange={(n) => n && f.setNetwork(n === "mainnet" ? "mainnet" : "testnet")}
            aria-labelledby="network-label"
          >
            <ToggleGroupItem value="testnet">{t.gateway.network.testnet}</ToggleGroupItem>
            <ToggleGroupItem value="mainnet">{t.gateway.network.mainnet}</ToggleGroupItem>
          </ToggleGroup>
          {f.network === "testnet" ? (
            choice
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{richFormat(t.gateway.network.mainnetBody, { network: t.names.mainnet }, { link: toolsLink })}</p>
              {urlField}
            </>
          )}
        </div>
      ) : (
        choice
      )}

      <div className="space-y-1.5 border-t border-border pt-4">
        <Small>{richFormat(t.gateway.network.note, { env: `CASCET_NETWORK=${CONNECT_NETWORKS[f.network].id}` }, { code: inlineCode })}</Small>
        {!MAINNET_LISTED && <Small>{rich(t.gateway.network.planned, { link: toolsLink })}</Small>}
      </div>
    </div>
  );
}

/** The listed gateway behind the first card: its MCP address, who runs it and a link to its live checks. */
function ListedGateway({ gateway, t, onSkip }: { gateway: Gateway; t: ConnectText; onSkip: () => void }) {
  const { lang } = useI18n();
  const testnet = gateway.network === "casper:casper-test";
  return (
    <div className="space-y-2.5 rounded-xl bg-muted/40 p-4 text-sm">
      <p>
        <span className="sr-only">{t.gateway.url.label}: </span>
        <code lang="en" className="font-mono text-xs text-foreground [overflow-wrap:anywhere]">
          {gateway.mcpUrl}
        </code>
      </p>
      <p className="text-pretty text-muted-foreground">
        {format(testnet ? t.gateway.listed.runByTestnet : t.gateway.listed.runBy, {
          operator: gateway.operator,
          network: networkName(gateway.network, t),
        })}{" "}
        <Link href={localizedHref(lang, `/tools#${gateway.id}`)} className={cn(linkClass, "inline-flex items-center gap-0.5")}>
          {t.gateway.listed.seeTools}
          <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </p>
      <p className="text-pretty text-muted-foreground">
        {t.gateway.listed.filled}{" "}
        {/* An in-page anchor: without JavaScript the browser scrolls to the setup; the click also moves focus there. */}
        <a
          href="#setup-preview"
          onClick={(event) => {
            event.preventDefault();
            onSkip();
          }}
          className={cn(linkClass, "whitespace-nowrap")}
        >
          {t.gateway.listed.skip}
        </a>
      </p>
    </div>
  );
}
