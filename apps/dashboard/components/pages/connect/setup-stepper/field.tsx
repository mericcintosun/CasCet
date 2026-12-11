"use client";

import * as React from "react";
import { Info, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AmountResult } from "@/lib/connect-config";
import { amountErrorText, type ConnectText } from "@/lib/connect-text";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

/** Inline program text (paths, flags, commands): mono, the same in every language. */
export const inlineCode = (s: string) => (
  <code lang="en" className="font-mono text-[0.92em] text-foreground">
    {s}
  </code>
);

/** Props a Field hands to its control: the hint or error it describes, and whether it is invalid. */
export interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export interface FieldProps {
  id: string;
  label: React.ReactNode;
  /** The env var the field writes, shown small next to the label. */
  setting?: string;
  hint?: React.ReactNode;
  error?: string | null;
  /** The error is the key parser's own English text (program output): lang="en". */
  errorIsProgram?: boolean;
  className?: string;
  children: (a: FieldA11y) => React.ReactNode;
}

/** A label, its env var, the control, then a hint or an error, wired with aria-describedby and aria-invalid. */
export function Field({ id, label, setting, hint, error, errorIsProgram = false, className, children }: FieldProps) {
  const described = [setting && `${id}-setting`, error ? `${id}-error` : hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Label htmlFor={id}>{label}</Label>
        {setting && (
          <code id={`${id}-setting`} lang="en" className="font-mono text-label text-muted-foreground">
            {setting}
          </code>
        )}
      </div>
      {children({ "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {(error || hint) && (
        <p
          id={error ? `${id}-error` : `${id}-hint`}
          lang={error && errorIsProgram ? "en" : undefined}
          className={cn("text-pretty text-xs", error ? "leading-snug text-destructive" : "leading-relaxed text-muted-foreground")}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

export interface AmountFieldProps {
  id: string;
  label: string;
  setting: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  result: AmountResult | null;
  /** "≈ $" of the amount at the seller's rate, or null. */
  usd: string | null;
  placeholder: string;
  t: ConnectText;
}

/** "Most per call" / "Most per session": whole tokens, with the token's symbol, ≈ $ and the raw value the setup gets. */
export function AmountField({ id, label, setting, unit, value, onChange, result, usd, placeholder, t }: AmountFieldProps) {
  const hint = result?.ok
    ? [usd && `≈ $${usd}`, format(t.limits.writtenAs, { raw: result.raw })].filter(Boolean).join(" · ")
    : format(t.limits.example, { unit, example: placeholder });
  return (
    <Field
      id={id}
      label={
        <>
          {label}
          <span className="sr-only">{format(t.limits.unitSr, { unit })}</span>
        </>
      }
      setting={setting}
      hint={<span className="font-mono tabular-nums">{hint}</span>}
      error={result && !result.ok ? amountErrorText(result, t) : null}
    >
      {(a) => (
        <div className="relative">
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            className="h-10 pr-20 font-mono text-[15px] tabular-nums"
            {...a}
          />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-xs text-muted-foreground">
            {unit}
          </span>
        </div>
      )}
    </Field>
  );
}

export type NoteVariant = "default" | "warning" | "destructive" | "success";

const NOTE_ICON: Record<NoteVariant, React.ElementType> = {
  default: Info,
  warning: TriangleAlert,
  destructive: ShieldAlert,
  success: ShieldCheck,
};

/** A static note (role="note", not an alert: it changes as the visitor types). */
export function Note({
  variant = "default",
  title,
  action,
  className,
  children,
}: {
  variant?: NoteVariant;
  title?: string;
  /** A small button under the text (a "go to" link). */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const Icon = NOTE_ICON[variant];
  return (
    <Alert variant={variant} role="note" className={className}>
      <Icon aria-hidden />
      {/* Not AlertTitle: its h5 would break the page's heading outline. */}
      {title && <p className="mb-1 font-medium leading-snug tracking-tight">{title}</p>}
      <AlertDescription className="text-pretty">{children}</AlertDescription>
      {action && <div className="mt-2">{action}</div>}
    </Alert>
  );
}

/** A radio card (a ToggleGroup item, role="radio"): a bordered choice with a radio dot, lime-edged when chosen. */
export const RADIO_CARD = cn(
  "h-auto w-full flex-col items-start justify-start gap-1 whitespace-normal rounded-xl px-4 py-3.5 text-left",
  "data-[state=on]:border-primary/70 data-[state=on]:bg-primary/[0.06] data-[state=on]:shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.35)]",
);

/** The inside of a RADIO_CARD: the title and the dot, then an optional line and a mono detail. */
export function RadioCardText({
  title,
  line,
  detail,
  program = false,
  detailProgram = false,
}: {
  title: string;
  line?: string;
  detail?: string;
  /** The title is program text (lang="en"). */
  program?: boolean;
  /** The detail is program text (lang="en"): a command, a file name. */
  detailProgram?: boolean;
}) {
  return (
    <>
      <span className="flex w-full items-start justify-between gap-3">
        <span lang={program ? "en" : undefined} className="text-sm font-semibold leading-5 text-foreground">
          {title}
        </span>
        <span
          aria-hidden
          className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-muted-foreground/60 transition-colors duration-short [[data-state=on]_&]:border-primary"
        >
          <span className="h-2 w-2 scale-0 rounded-full bg-primary transition-transform duration-short ease-out-expo [[data-state=on]_&]:scale-100" />
        </span>
      </span>
      {line && <span className="text-xs font-normal leading-snug text-muted-foreground">{line}</span>}
      {detail && (
        <span lang={detailProgram ? "en" : undefined} className="font-mono text-[11px] font-normal leading-snug text-muted-foreground">
          {detail}
        </span>
      )}
    </>
  );
}

/** A small muted line under a group of fields. */
export function Small({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-pretty text-xs leading-relaxed text-muted-foreground", className)}>{children}</p>;
}

/**
 * The trigger of a step's "Advanced" disclosure: the word on the left, the current values on the right, so a
 * closed disclosure still says what it holds. `program`: the values are program text (a key type, a path).
 */
export function AdvancedTrigger({ label, value, program = false }: { label: string; value: string; program?: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 items-baseline justify-between gap-x-4 pr-3">
      <span>{label}</span>
      <span lang={program ? "en" : undefined} className="min-w-0 truncate font-mono text-xs font-normal text-muted-foreground">
        {value}
      </span>
    </span>
  );
}

/** A step's "Advanced" disclosure: closed by default, one per step (the warnings say "under Advanced"). */
export function AdvancedSection({
  label,
  value,
  program,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  value: string;
  program?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Accordion type="single" collapsible value={open ? "advanced" : ""} onValueChange={(v) => onOpenChange(v === "advanced")}>
      <AccordionItem value="advanced" className="rounded-xl border border-border px-4">
        <AccordionTrigger className="py-3.5 text-sm">
          <AdvancedTrigger label={label} value={value} program={program} />
        </AccordionTrigger>
        <AccordionContent className="space-y-5 pr-0 pt-1">{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
