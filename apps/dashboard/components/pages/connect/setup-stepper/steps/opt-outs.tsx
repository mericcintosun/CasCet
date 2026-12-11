"use client";

import * as React from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ConnectText } from "@/lib/connect-text";
import { cn } from "@/lib/utils";
import type { ConnectFormState } from "../use-connect-form";

/**
 * The two explicit opt-outs of `cascet connect`. A switch is on only while its opt-out is in effect (the field it
 * replaces is empty); with the fields filled in it is off, disabled, and says it is not needed.
 */
export function OptOuts({ f, t }: { f: ConnectFormState; t: ConnectText }) {
  const o = t.advanced.optOuts;
  return (
    <div className="space-y-3">
      <p className="text-pretty text-xs leading-relaxed text-muted-foreground">{o.intro}</p>
      <OptOut
        id="opt-any-seller"
        on={f.shared.allowAnySeller}
        needed={f.form.sellerOverrideNeeded}
        onChange={(on) => f.setOption("allowAnySeller", on)}
        label={o.anySeller.label}
        envVar="CASCET_ALLOW_ANY_SELLER=1"
        warning={o.anySeller.warning}
        notNeeded={o.anySeller.notNeeded}
      />
      <OptOut
        id="opt-unlimited"
        on={f.shared.allowUnlimitedBudget}
        needed={f.form.budgetOverrideNeeded}
        onChange={(on) => f.setOption("allowUnlimitedBudget", on)}
        label={o.unlimited.label}
        envVar="CASCET_ALLOW_UNLIMITED_BUDGET=1"
        warning={o.unlimited.warning}
        notNeeded={o.unlimited.notNeeded}
      />
    </div>
  );
}

function OptOut({
  id,
  on,
  needed,
  onChange,
  label,
  envVar,
  warning,
  notNeeded,
}: {
  id: string;
  on: boolean;
  needed: boolean;
  onChange: (on: boolean) => void;
  label: string;
  envVar: string;
  warning: string;
  notNeeded: string;
}) {
  const active = on && needed;
  return (
    <div className={cn("rounded-lg border px-3.5 py-3 transition-colors duration-short", active ? "border-destructive/60 bg-destructive/5" : "border-border")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <Label htmlFor={id} className={cn(!needed && "text-muted-foreground")}>
            {label}
          </Label>
          <code lang="en" className="block break-all font-mono text-label text-muted-foreground">
            {envVar}
          </code>
        </div>
        <Switch
          id={id}
          checked={active}
          disabled={!needed}
          onCheckedChange={onChange}
          aria-describedby={`${id}-note`}
          className="mt-0.5 data-[state=checked]:border-destructive data-[state=checked]:bg-destructive"
        />
      </div>
      <p id={`${id}-note`} className={cn("mt-2 text-pretty text-xs leading-relaxed", active ? "text-destructive" : "text-muted-foreground")}>
        {needed ? warning : notNeeded}
      </p>
    </div>
  );
}
