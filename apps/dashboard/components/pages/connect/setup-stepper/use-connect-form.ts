"use client";

import * as React from "react";
import {
  connectNetworkOf,
  type ConnectNetwork,
  type ConnectStart,
  type GatewayQuote,
  type GatewayTab,
  type LimitValues,
} from "@/lib/connect-config";
import {
  deriveConnectForm,
  INITIAL_SHARED,
  sellerEntries,
  sellerPublicKeys,
  stepStates,
  type SetupOutput,
  type SharedSettings,
} from "@/lib/connect-form";
import { useAccountHashes } from "@/lib/use-account-hashes";

/**
 * The state of the /connect setup and everything derived from it (lib/connect-form.ts). The query decides where
 * the form starts (readConnectStart): a reviewed preset fills in the listed gateway without a warning; a link's
 * other parameters fill in "Another gateway" under one; nothing selects mainnet.
 */
export function useConnectForm(start: ConnectStart, quotes: readonly GatewayQuote[]) {
  const { prefill } = start;
  const [network, setNetwork] = React.useState<ConnectNetwork>("testnet");
  const [gatewayTab, setGatewayTab] = React.useState<GatewayTab>(start.tab);
  const [listed, setListed] = React.useState<LimitValues>(start.listed);
  const [other, setOther] = React.useState<LimitValues>(start.other);
  const [shared, setShared] = React.useState<SharedSettings>(INITIAL_SHARED);
  const [output, setOutput] = React.useState<SetupOutput>("claude");
  // Values a link filled in get no "limits are set" assurance until one of them is changed or the notice confirmed.
  const [edited, setEdited] = React.useState(false);
  const [prefillChecked, setPrefillChecked] = React.useState(false);

  // The preset's gateway runs on testnet, so mainnet always uses the "Another gateway" values.
  const usingListed = network === "testnet" && gatewayTab === "listed";
  const values = usingListed ? listed : other;

  const setValue = <K extends keyof LimitValues>(key: K, value: LimitValues[K]) => {
    if (usingListed) {
      setListed((p) => ({ ...p, [key]: value }));
      return;
    }
    if ((prefill.appliedFields as readonly string[]).includes(key)) setEdited(true);
    setOther((p) => ({ ...p, [key]: value }));
  };
  const setOption = <K extends keyof SharedSettings>(key: K, value: SharedSettings[K]) => setShared((p) => ({ ...p, [key]: value }));

  // Seller public keys are converted to account hashes in the browser (casper-js-sdk, loaded on first use).
  const publicKeys = React.useMemo(() => sellerPublicKeys(sellerEntries(values.sellers)), [values.sellers]);
  const { conversions, retry: retryConversions } = useAccountHashes(publicKeys);
  const form = React.useMemo(() => deriveConnectForm({ values, shared, network, conversions }), [values, shared, network, conversions]);

  // The live prices of the chosen gateway, when the site lists it (read on the server).
  const gateway = form.gateway;
  const quote = gateway?.ok ? (quotes.find((q) => q.mcpUrl === gateway.url && connectNetworkOf(q.network) === network) ?? null) : null;
  const prefilled = prefill.applied.length > 0;
  const prefillUnchecked = !usingListed && prefilled && !prefillChecked;
  const assured = usingListed || !prefilled || edited || prefillChecked;
  const states = stepStates(form, { output, prefillUnchecked, quote });

  return {
    start,
    network,
    setNetwork,
    gatewayTab,
    setGatewayTab,
    usingListed,
    values,
    setValue,
    shared,
    setOption,
    output,
    setOutput,
    form,
    quote,
    retryConversions,
    prefillUnchecked,
    confirmPrefill: () => setPrefillChecked(true),
    assured,
    states,
  };
}

export type ConnectFormState = ReturnType<typeof useConnectForm>;
