"use client";

import { Plus, X } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rawToTokens } from "@/lib/connect/amounts";
import { localNumber } from "@/lib/connect/text";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { SETUP_EXAMPLES } from "@/lib/sell/setup";
import { Field } from "./field";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading } from "./wizard-parts";

/** The priced tools, one row each with its price in token units, then the free tools and the default price. */
export function ToolsCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { lang } = useI18n();
  const { form, set, errorFor, setTool, addTool, removeTool, toolIssueOf, priceOf, decimals, symbol } = wizard;
  return (
    <Card>
      <CardHeader>
        {/* On a phone the button sits under the text, so the lead keeps the card's full width. */}
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
          <div>
            <CardHeading>{t.tools.title}</CardHeading>
            <CardDescription>{t.tools.lead}</CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={addTool} className="shrink-0">
            <Plus aria-hidden className="h-3.5 w-3.5" /> {t.tools.add}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {form.tools.map((tool, i) => {
          const raw = priceOf(tool.price);
          const label = tool.name.trim() || format(t.tools.fallbackName, { n: i + 1 });
          const issue = toolIssueOf(tool.name);
          const onPrice = issue !== null && issue.path.endsWith(".price");
          const errorId = `tool-${i}-error`;
          const unitsId = `tool-${i}-units`;
          const labelClass = "text-xs text-muted-foreground";
          return (
            <div key={i} role="group" aria-label={format(t.tools.group, { n: i + 1 })} className="space-y-2 rounded-md border border-border/70 p-3">
              {/* On a phone the name takes the first row, the price and the remove button the second. */}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_auto]">
                <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-1">
                  <Label htmlFor={`tool-${i}-name`} className={labelClass}>
                    {t.tools.name}
                  </Label>
                  <Input
                    id={`tool-${i}-name`}
                    value={tool.name}
                    onChange={(e) => setTool(i, { name: e.target.value })}
                    placeholder={SETUP_EXAMPLES.toolName}
                    spellCheck={false}
                    aria-invalid={issue !== null && !onPrice ? true : undefined}
                    aria-describedby={issue !== null && !onPrice ? errorId : undefined}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`tool-${i}-price`} className={labelClass}>
                    {t.tools.price}
                  </Label>
                  <Input
                    id={`tool-${i}-price`}
                    value={tool.price}
                    onChange={(e) => setTool(i, { price: e.target.value })}
                    placeholder={SETUP_EXAMPLES.price}
                    aria-invalid={onPrice ? true : undefined}
                    aria-describedby={[onPrice ? errorId : null, raw !== null ? unitsId : null].filter(Boolean).join(" ") || undefined}
                  />
                </div>
                <Button type="button" size="icon" variant="ghost" onClick={() => removeTool(i)} aria-label={format(t.tools.remove, { name: label })}>
                  <X aria-hidden className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`tool-${i}-desc`} className={labelClass}>
                  {`${t.tools.description} (${t.settle.optional})`}
                </Label>
                <Input id={`tool-${i}-desc`} value={tool.description} onChange={(e) => setTool(i, { description: e.target.value })} />
              </div>
              {issue !== null && (
                <p id={errorId} lang={issue.en ? "en" : undefined} className="text-[11px] leading-snug text-destructive">
                  {issue.message}
                </p>
              )}
              {raw !== null && (
                <p id={unitsId} className="text-[11px] text-muted-foreground">
                  {format(t.tools.units, { amount: localNumber(rawToTokens(raw, decimals), lang), symbol })}
                </p>
              )}
            </div>
          );
        })}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="free-tools" label={t.tools.free} hint={t.tools.freeHint} error={errorFor("free-tools")}>
            {(a) => (
              <Input
                id="free-tools"
                value={form.freeTools}
                onChange={(e) => set("freeTools", e.target.value)}
                placeholder={format(t.tools.examplePrefix, { value: SETUP_EXAMPLES.freeTools })}
                {...a}
              />
            )}
          </Field>
          <Field id="default-price" label={t.tools.default} hint={t.tools.defaultHint} error={errorFor("default-price")}>
            {(a) => (
              <Input
                id="default-price"
                value={form.defaultPrice}
                onChange={(e) => set("defaultPrice", e.target.value)}
                placeholder={format(t.tools.examplePrefix, { value: SETUP_EXAMPLES.defaultPrice })}
                {...a}
              />
            )}
          </Field>
        </div>
      </CardContent>
    </Card>
  );
}
