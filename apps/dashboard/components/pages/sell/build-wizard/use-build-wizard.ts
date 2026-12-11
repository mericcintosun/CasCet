"use client";

import * as React from "react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { parsePayeeInput, resolvePayTo } from "@/lib/casper/keys";
import { useAccountHashes } from "@/lib/casper/use-account-hashes";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { buyerSetupHref, initialSetupForm, liveRateFor, settlementPreset, type LiveRates, type Settlement, type SetupForm, type ToolRow } from "@/lib/sell/setup";
import { checkSetup, issueOfField, toolIssueOf } from "@/lib/sell/setup-check";
import { facilitatorHowto } from "@/lib/sell/setup-commands";
import { amountDecimals, highestToolPrice, toolPriceUnits, withNewTool, withTool, withoutTool } from "@/lib/sell/setup-tools";
import { formatUtcDate } from "@/lib/shared/format-date";

/**
 * The state of the /sell setup form and everything derived from it (lib/sell/setup*.ts): the payee as an account
 * hash, the config file, its issues, each tool's price in token units, the commands and the buyer link.
 */
export function useBuildWizard(t: SellDictionary["wizard"], rates: LiveRates | null) {
  const { lang } = useI18n();
  const [form, setForm] = React.useState<SetupForm>(() => {
    const opened = initialSetupForm(rates);
    return { ...opened, tools: opened.tools.map((tool) => ({ ...tool, description: t.tools.exampleDescription })) };
  });
  const set = <K extends keyof SetupForm>(key: K, value: SetupForm[K]) => setForm((p) => ({ ...p, [key]: value }));

  // ── payTo: account hash in, public key converted client-side (M01 / M41) ──
  const payee = React.useMemo(() => parsePayeeInput(form.payTo), [form.payTo]);
  const { conversions, retry: retryConversion } = useAccountHashes(payee.kind === "public-key" ? [payee.publicKey] : []);
  const conversion = payee.kind === "public-key" ? conversions.get(payee.publicKey) : undefined;
  // The account hash that receives the payments, or null with the reason. Never the raw input (M01).
  const { payTo, issue: payToIssue } = resolvePayTo(payee, conversion);

  const { asset, tokensPerUsd, json, issues } = React.useMemo(
    () => checkSetup(form, { payTo, issue: payToIssue }, t),
    [form, payTo, payToIssue, t],
  );
  const assetHash = asset.ok ? asset.hash : null;

  /** Per-call price in token units for each tool, when the price, the rate and the asset are valid. */
  const priceOf = (price: string) => toolPriceUnits(price, form.assetDecimals, tokensPerUsd);
  const decimals = amountDecimals(form.assetDecimals);

  return {
    form,
    set,
    setTool: (index: number, patch: Partial<ToolRow>) => setForm((p) => withTool(p, index, patch)),
    addTool: () => setForm(withNewTool),
    removeTool: (index: number) => setForm((p) => withoutTool(p, index)),
    /** Choose who settles: fills in that setup's token, its live rate and its facilitator. */
    chooseSettlement: (value: string) => setForm((p) => ({ ...p, ...settlementPreset(value as Settlement, rates) })),
    selfHosted: form.settlement === "self-hosted",

    payee,
    convertedHash: conversion && "hash" in conversion ? conversion.hash : null,
    conversionFailure: conversion && "error" in conversion ? conversion : null,
    retryConversion,
    payTo,
    payToIssue,

    json,
    issues,
    /** Each field shows its own issue under it; the list beside the config names every issue. */
    errorFor: (fieldId: string) => issueOfField(issues, fieldId),
    toolIssueOf: (name: string) => toolIssueOf(issues, name),

    priceOf,
    decimals,
    symbol: form.assetSymbol.trim() || t.tools.tokensFallback,
    /** The public test gateway's live rates, or null when they could not be read. */
    rates,
    // Its rate for the token in the form, and the date of its prices.
    liveRate: liveRateFor(rates, form.assetPackageHash),
    liveRateDate: rates ? formatUtcDate(rates.asOf, lang) : null,

    /** Starts the self-hosted facilitator for this seller and token. */
    facilitatorCommand: facilitatorHowto(payTo, assetHash),
    // Hand the buyer side to /connect: the public gateway URL, seller, asset, the highest per-call price and a
    // session limit. /connect always starts on testnet and only allowlists account hashes (payTo is one).
    connectHref: buyerSetupHref({ publicUrl: form.publicUrl, payTo, assetHash, perCallRaw: highestToolPrice(form.tools, priceOf), decimals }),
  };
}

/** What the cards of the form read and call. */
export type BuildWizardModel = ReturnType<typeof useBuildWizard>;
