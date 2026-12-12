"use client";

import type { SellDictionary } from "@/lib/i18n/en/sell";
import type { LiveRates } from "@/lib/sell/setup";
import { AddressCard } from "./address-card";
import { ConfigCard } from "./config-card";
import { PaymentCard } from "./payment-card";
import { RunCard } from "./run-card";
import { ServerCard } from "./server-card";
import { SettlementCard } from "./settlement-card";
import { ToolsCard } from "./tools-card";
import { useBuildWizard } from "./use-build-wizard";

export interface BuildWizardProps {
  t: SellDictionary["wizard"];
  /** How the page names the token of each setup: CX402 (self-hosted) and the official test Wrapped CSPR (hosted). */
  tokens: { selfHosted: string; hosted: string };
  /** Tokens per US dollar of the public test gateway's live prices (lib/sell/setup.ts), or null when unavailable. */
  rates?: LiveRates | null;
}

/**
 * The do-it-yourself seller setup on /sell: a cascet.config.json for Casper testnet, checked against the
 * gateway's schema, and the commands that run it. Every visible word comes from `t` (sell.wizard).
 */
export function BuildWizard({ t, tokens, rates = null }: BuildWizardProps) {
  const wizard = useBuildWizard(t, rates);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      {/* form */}
      <div className="min-w-0 space-y-5">
        <ServerCard t={t} wizard={wizard} />
        <AddressCard t={t} wizard={wizard} />
        <PaymentCard t={t} wizard={wizard} />
        <SettlementCard t={t} tokens={tokens} wizard={wizard} />
        <ToolsCard t={t} wizard={wizard} />
      </div>

      {/* live output */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <ConfigCard t={t} wizard={wizard} />
        <RunCard t={t} wizard={wizard} />
      </div>
    </div>
  );
}
