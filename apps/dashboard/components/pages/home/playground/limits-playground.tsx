"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import type { PlaygroundDictionary } from "@/lib/i18n/en/playground";
import { format } from "@/lib/i18n/format";
import { showDollars } from "@/lib/playground/amounts";
import { PLAYGROUND_CALLS, SIM_SELLER_IDS, SIM_TOKEN_IDS, type PlaygroundCall } from "@/lib/playground/scenario";
import { BUDGET_RANGES, LIMIT_IDS, budgetRows, lastOutcomes, limitOf, setAllowed, setBudget, type LimitId } from "@/lib/playground/session";
import { cn } from "@/lib/utils";
import { BudgetMeter } from "./budget-meter";
import { CallPad, type CallPadItem } from "./call-pad";
import { LimitRow } from "./limit-row";
import { PaymentTrack } from "./payment-track";
import { SessionLog, type LogItem } from "./session-log";
import { usePlayground } from "./use-playground";

export interface LimitsPlaygroundProps {
  /** getDictionary(lang).playground */
  t: PlaygroundDictionary;
  /** homeView(...).limits.items: the four limits ({ id, title, body }) in the order CasCet checks them. */
  items: HomeView["limits"]["items"];
  lang: Lang;
  className?: string;
}

type Budget = "perCall" | "perSession";
type ListLimit = "payTo" | "assets";

/**
 * The limits playground of the home page (#limits): one instrument instead of four cards. Left, "Your limits":
 * who the agent can pay, in which token, the most per call and the most per session. Right, a simulated agent:
 * six sample calls, the path a payment travels (agent → CasCet and its four checks → paid tool), what happened to
 * each call in plain words, and what is left of the session limit. Every decision comes from lib/playground.
 * Clearly a simulation: prices are sample dollar amounts, nothing is paid, and no account or balance appears.
 */
export function LimitsPlayground({ t, items, lang, className }: LimitsPlaygroundProps) {
  const pg = usePlayground();
  const { controls, editControls } = pg;
  const uid = React.useId();

  const itemOf = (id: LimitId) => items.find((item) => item.id === id) ?? { id, title: id, body: "" };
  const idOf = (id: LimitId, part: "title" | "note") => `${uid}-${id}-${part}`;
  const dollars = (cents: number) => showDollars(cents, lang);

  const listControl = (id: ListLimit) => {
    const options =
      id === "payTo"
        ? SIM_SELLER_IDS.map((value) => ({ value, label: t.sellers[value] }))
        : SIM_TOKEN_IDS.map((value) => ({ value, label: t.tokens[value] }));
    return (
      <ToggleGroup
        type="multiple"
        variant="outline"
        size="sm"
        value={controls[id]}
        onValueChange={(values) => editControls((c) => setAllowed(c, id, values))}
        aria-labelledby={idOf(id, "title")}
        aria-describedby={idOf(id, "note")}
        className="justify-start gap-1.5"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} className="group gap-2">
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

  const budgetControl = (id: Budget) => (
    <Slider
      value={[Math.min(Math.max(controls[id], BUDGET_RANGES[id].min), BUDGET_RANGES[id].max)]}
      {...BUDGET_RANGES[id]}
      onValueChange={([cents]) => {
        if (cents !== undefined) editControls((c) => setBudget(c, id, Math.round(cents)));
      }}
      thumbLabel={itemOf(id).title}
      valueText={dollars(controls[id])}
      className="py-1.5"
    />
  );

  const detailOf = (call: PlaygroundCall) => `${t.sellers[call.sellerId]} · ${t.tokens[call.tokenId]}`;
  const outcomes = lastOutcomes(pg.session);
  const flyingId = pg.flight ? (pg.shown?.call.id ?? null) : null;
  const calls: CallPadItem[] = PLAYGROUND_CALLS.map((call) => ({
    id: call.id,
    tool: t.tools[call.toolId],
    detail: detailOf(call),
    price: dollars(call.cents),
    label: format(t.session.callLabel, {
      tool: t.tools[call.toolId],
      seller: t.sellers[call.sellerId],
      price: dollars(call.cents),
      token: t.tokens[call.tokenId],
    }),
    outcome: outcomes[call.id],
  }));
  const fire = (id: string) => {
    const call = PLAYGROUND_CALLS.find((c) => c.id === id);
    if (call) pg.fire(call);
  };

  const logItems: LogItem[] = pg.session.entries.map(({ seq, call, decision }) => ({
    seq,
    tool: t.tools[call.toolId],
    seller: t.sellers[call.sellerId],
    paid: decision.ok,
    summary: decision.ok ? format(t.session.paid, { price: dollars(call.cents) }) : t.session.blocked[limitOf(decision.limit)],
  }));

  const shown = pg.shown;
  const settled = pg.session.entries[0];
  const exhausted = settled !== undefined && !settled.decision.ok && settled.decision.limit === "session";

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
        <div className="border-b border-border px-5 pt-5 sm:px-6 sm:pt-6 lg:col-span-5 lg:border-b-0 lg:border-r">
          <h3 className="text-heading text-foreground">{t.limits.title}</h3>
          <ul className="mt-1 divide-y divide-border">
            {LIMIT_IDS.map((id, i) => {
              const list = id === "payTo" || id === "assets";
              const empty = list && controls[id].length === 0;
              return (
                <LimitRow
                  key={id}
                  title={itemOf(id).title}
                  value={list ? undefined : dollars(controls[id])}
                  mark={pg.marks[i] ?? "idle"}
                  note={empty ? { text: t.limits.emptyList, warn: true } : { text: itemOf(id).body, warn: false }}
                  titleId={idOf(id, "title")}
                  noteId={idOf(id, "note")}
                >
                  {list ? listControl(id) : budgetControl(id)}
                </LimitRow>
              );
            })}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-6 lg:col-span-7">
          <h3 className="text-heading text-foreground">{t.session.title}</h3>
          <CallPad title={t.session.callsTitle} calls={calls} flyingId={flyingId} onCall={fire} />
          <div className="dark stage overflow-hidden rounded-xl border border-stage-border">
            <PaymentTrack
              className="hairline-grid"
              labels={t.track}
              marks={pg.marks}
              call={shown ? { tool: t.tools[shown.call.toolId], detail: `${t.sellers[shown.call.sellerId]} · ${dollars(shown.call.cents)}` } : null}
              outcome={pg.flight || !shown ? null : shown.decision.ok ? "paid" : "refused"}
              flight={pg.flight}
              reduce={pg.reduce}
              onGate={pg.reveal}
              onLanded={pg.land}
            />
            <SessionLog className="h-44 border-t border-stage-border bg-stage lg:h-40" title={t.session.logTitle} empty={t.session.logEmpty} items={logItems} />
          </div>
        </div>

        {/* The foot of the panel: start over under the limits, what is left of the session under the agent. On a
            phone the meter comes first, right under the list of outcomes. Start over is quiet until there is
            something to undo, and steps forward once the session limit has blocked a call. */}
        <div className="order-last flex items-center px-5 pb-5 sm:px-6 lg:order-none lg:col-span-5 lg:border-r lg:border-t lg:border-border lg:py-4">
          <Button
            type="button"
            variant={pg.touched ? "outline" : "ghost"}
            size="sm"
            onClick={pg.startOver}
            className={cn("h-8 gap-1.5 px-3", exhausted ? "border-primary/60 text-foreground" : pg.touched ? "text-foreground" : "-ml-3 text-muted-foreground")}
          >
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            {t.startOver}
          </Button>
        </div>
        <BudgetMeter
          className="px-5 pb-4 sm:px-6 lg:col-span-7 lg:border-t lg:border-border lg:py-4"
          title={t.session.budgetTitle}
          leftOf={t.session.budgetLeft}
          rows={budgetRows(controls, pg.session.spent).map((row) => ({
            id: row.tokenId,
            token: t.tokens[row.tokenId],
            left: dollars(row.left),
            total: dollars(row.cap),
            share: row.share,
            low: row.low,
          }))}
        />
      </div>
    </div>
  );
}
