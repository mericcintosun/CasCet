"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatUtcDateTime } from "@/lib/format-date";
import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import type { PlaygroundDictionary } from "@/lib/i18n/en/playground";
import { format } from "@/lib/i18n/format";
import { showPrice } from "@/lib/playground/amounts";
import { SIM_SELLER_IDS, SIM_TOKENS, SIM_TOKEN_IDS, type PlaygroundCall, type PlaygroundScenario } from "@/lib/playground/scenario";
import {
  BUDGET_RANGES,
  LIMIT_ENV,
  LIMIT_IDS,
  budgetRows,
  lastOutcomes,
  latestEntry,
  limitOf,
  limitOfEnv,
  setAllowed,
  setBudget,
  switchLimit,
  type LimitId,
} from "@/lib/playground/session";
import { cn } from "@/lib/utils";
import { AmountField } from "./amount-field";
import { BudgetMeter } from "./budget-meter";
import { CallPad, type CallPadItem } from "./call-pad";
import { LimitRow } from "./limit-row";
import { PaymentTrack } from "./payment-track";
import { SessionLog, type LogItem } from "./session-log";
import { usePlayground } from "./use-playground";

export interface LimitsPlaygroundProps {
  /** getDictionary(lang).playground */
  t: PlaygroundDictionary;
  /** homeView(...).limits.items: the four limits ({ env, title, body }) in the bridge's order. */
  items: HomeView["limits"]["items"];
  /** playgroundScenario(prices) of lib/playground/scenario.ts, built on the server. */
  scenario: PlaygroundScenario;
  lang: Lang;
  className?: string;
}

type Item = LimitsPlaygroundProps["items"][number];
type Budget = "perCall" | "perSession";
type ListLimit = "payTo" | "assets";

/**
 * The limits playground of the home page (#limits, design-v5.md home §3): one instrument instead of four cards.
 * Left, "Your limits": the bridge's four limits, each with a switch and its control. Right, a simulated agent
 * session: six sample calls, the track a payment travels (agent → bridge and its four gates → paid tool), the
 * bridge's decisions in a live log, and the session budget per token. Every decision comes from
 * lib/playground (the mirror of the bridge's SpendPolicy), so a refusal shows the bridge's exact words. Clearly a
 * simulation: nothing is paid or signed, and no real account, hash or balance appears.
 */
export function LimitsPlayground({ t, items, scenario, lang, className }: LimitsPlaygroundProps) {
  const pg = usePlayground(scenario);
  const { controls, editControls } = pg;
  const uid = React.useId();
  const [invalid, setInvalid] = React.useState<Record<Budget, boolean>>({ perCall: false, perSession: false });

  const byLimit = React.useMemo(() => {
    const map = new Map<LimitId, Item>();
    for (const item of items) {
      const id = limitOfEnv(item.env);
      if (id) map.set(id, item);
    }
    return map;
  }, [items]);
  const itemOf = (id: LimitId): Item => byLimit.get(id) ?? { env: LIMIT_ENV[id], title: id, body: "" };
  const titleOf = (id: LimitId) => itemOf(id).title;
  const priceOf = (call: PlaygroundCall) => showPrice(call.amount, SIM_TOKENS[call.tokenId].symbol, lang);
  const idOf = (id: LimitId, part: "title" | "note") => `${uid}-${id}-${part}`;

  const flagInvalid = React.useMemo(
    () =>
      Object.fromEntries(
        (["perCall", "perSession"] as const).map((id) => [
          id,
          (value: boolean) => setInvalid((state) => (state[id] === value ? state : { ...state, [id]: value })),
        ]),
      ) as Record<Budget, (value: boolean) => void>,
    [],
  );

  const note = (id: LimitId): { text: string; warn: boolean } => {
    if (!controls[id].on) return { text: t.limits.off[id], warn: true };
    if ((id === "payTo" || id === "assets") && controls[id].ids.length === 0) return { text: t.limits.emptyList, warn: true };
    if ((id === "perCall" || id === "perSession") && invalid[id]) return { text: t.limits.invalidAmount, warn: true };
    return { text: itemOf(id).body, warn: false };
  };

  const listControl = (id: ListLimit) => {
    const options =
      id === "payTo"
        ? SIM_SELLER_IDS.map((s) => ({ value: s, label: t.sellers[s] }))
        : SIM_TOKEN_IDS.map((s) => ({ value: s, label: SIM_TOKENS[s].symbol }));
    return (
      <ToggleGroup
        type="multiple"
        variant="outline"
        size="sm"
        value={controls[id].ids}
        onValueChange={(values) => editControls((c) => setAllowed(c, id, values))}
        disabled={!controls[id].on}
        aria-label={titleOf(id)}
        className="justify-start gap-1.5"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} className={cn("group gap-2", id === "assets" && "font-mono")}>
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full border border-muted-foreground/70 transition-colors duration-micro group-data-[state=on]:border-primary group-data-[state=on]:bg-primary"
            />
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  };

  const ticks = React.useMemo(() => [...new Set(scenario.calls.map((call) => Number(call.amount)))], [scenario.calls]);
  const amountControl = (id: Budget) => (
    <AmountField
      value={controls[id].amount}
      onValue={(whole) => editControls((c) => setBudget(c, id, whole))}
      onInvalid={flagInvalid[id]}
      range={BUDGET_RANGES[id]}
      ticks={id === "perCall" ? ticks : undefined}
      disabled={!controls[id].on}
      lang={lang}
      unit={t.limits.unit}
      thumbLabel={titleOf(id)}
      fieldLabel={format(t.limits.fieldLabel, { limit: titleOf(id), unit: t.limits.unit })}
      describedBy={idOf(id, "note")}
    />
  );

  const outcomes = lastOutcomes(pg.session);
  const flyingId = pg.flight ? (pg.shown?.call.id ?? null) : null;
  const calls: CallPadItem[] = scenario.calls.map((call) => {
    const seller = t.sellers[call.sellerId];
    const price = priceOf(call);
    return {
      id: call.id,
      tool: call.toolId,
      seller,
      price,
      label: format(t.session.callLabel, { tool: call.toolId, seller, price }),
      outcome: outcomes[call.id],
    };
  });
  const fire = (id: string) => {
    const call = scenario.calls.find((c) => c.id === id);
    if (call) pg.fire(call);
  };

  const logItems: LogItem[] = pg.session.entries.map(({ seq, call, decision }) => ({
    seq,
    tool: call.toolId,
    seller: t.sellers[call.sellerId],
    paid: decision.ok,
    summary: decision.ok
      ? format(t.session.paid, { price: priceOf(call) })
      : format(t.session.refused, { limit: titleOf(limitOf(decision.limit)) }),
    reason: decision.ok ? null : decision.reason,
  }));

  const shown = pg.shown;
  const settled = latestEntry({ ...pg.session, flight: null });
  const exhausted = settled !== null && !settled.decision.ok && settled.decision.limit === "session";
  const asOf = scenario.pricesAsOf && formatUtcDateTime(scenario.pricesAsOf, lang);

  return (
    <div
      role="group"
      aria-label={t.label}
      className={cn("overflow-hidden rounded-2xl border border-border bg-card text-card-foreground", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-5 py-3 sm:px-6">
        <p className="text-sm font-semibold tracking-tight text-foreground">{t.label}</p>
        <Badge variant="outline" className="gap-1.5 border-dashed border-muted-foreground/50 font-normal text-muted-foreground">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-warning" />
          {t.simulation}
        </Badge>
      </div>

      <div className="grid lg:grid-cols-12">
        <div className="flex flex-col border-b border-border px-5 pt-5 sm:px-6 sm:pt-6 lg:col-span-5 lg:border-b-0 lg:border-r">
          <h3 className="text-heading text-foreground">{t.limits.title}</h3>
          <ul className="mt-1 divide-y divide-border">
            {LIMIT_IDS.map((id, i) => (
              <LimitRow
                key={id}
                title={titleOf(id)}
                env={itemOf(id).env}
                on={controls[id].on}
                onToggle={(on) => editControls((c) => switchLimit(c, id, on))}
                switchLabel={format(t.limits.switchLabel, { limit: titleOf(id) })}
                mark={pg.marks[i] ?? "idle"}
                note={note(id)}
                titleId={idOf(id, "title")}
                noteId={idOf(id, "note")}
              >
                {id === "payTo" || id === "assets" ? listControl(id) : amountControl(id)}
              </LimitRow>
            ))}
          </ul>
          {/* Each column owns its action: the limits reset here, the session restarts under its budget. Quiet
              while the limits are the starting ones, outlined once there is something to undo. */}
          <div className="-mx-5 mt-auto border-t border-border px-5 py-3 sm:-mx-6 sm:px-6">
            <Button
              type="button"
              variant={pg.changed ? "outline" : "ghost"}
              size="sm"
              onClick={pg.resetControls}
              className={cn("h-7 gap-1.5 px-2.5", pg.changed ? "text-foreground" : "text-muted-foreground")}
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {t.reset}
            </Button>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-6 lg:col-span-7">
          <h3 className="text-heading text-foreground">{t.session.title}</h3>
          <CallPad title={t.session.callsTitle} calls={calls} flyingId={flyingId} onCall={fire} />
          <div className="dark stage overflow-hidden rounded-xl border border-stage-border">
            <PaymentTrack
              className="hairline-grid"
              labels={t.track}
              marks={pg.marks}
              call={shown ? { tool: shown.call.toolId, detail: `${t.sellers[shown.call.sellerId]} · ${priceOf(shown.call)}` } : null}
              outcome={pg.flight || !shown ? null : shown.decision.ok ? "paid" : "refused"}
              flight={pg.flight}
              reduce={pg.reduce}
              onGate={pg.reveal}
              onLanded={pg.land}
            />
            <SessionLog
              className="h-64 border-t border-stage-border bg-stage sm:h-56"
              title={t.session.logTitle}
              empty={t.session.logEmpty}
              items={logItems}
            />
          </div>
          <BudgetMeter
            t={t.session}
            rows={budgetRows(pg.limits, pg.session.spent)}
            lang={lang}
            onNewSession={pg.newSession}
            exhausted={exhausted}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1 border-t border-border bg-muted/40 px-5 py-3 text-xs leading-5 text-muted-foreground sm:px-6 lg:flex-row lg:justify-between lg:gap-8">
        <p>{t.fidelity}</p>
        <p>{asOf ? format(t.prices.live, { time: asOf }) : t.prices.fallback}</p>
      </div>
    </div>
  );
}
