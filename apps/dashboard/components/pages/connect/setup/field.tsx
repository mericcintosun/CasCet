"use client";

import * as React from "react";
import { Info, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AmountResult } from "@/lib/connect/amounts";
import { amountErrorText, type ConnectText } from "@/lib/connect/text";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

/** Inline program text (paths, flags, commands): mono, the same in every language. */
export const inlineCode = (s: string) => (
  <code lang="en" className="font-mono text-[0.92em] text-foreground">
    {s}
  </code>
);

/** The edge of a text field: 3:1 against the page in both themes (the shared input border is fainter). */
export const FIELD_EDGE = "border-muted-foreground/70 dark:border-muted-foreground/60";

/** The chosen item of a segmented choice: an inset ring, so the choice does not rest on the lime fill alone (light theme). */
export const SEGMENT_ON = "data-[state=on]:shadow-[inset_0_0_0_1px_hsl(var(--ring))]";

/** Props a Field hands to its control: the hint or error it describes, and whether it is invalid. */
export interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export interface FieldProps {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  /** The error is the key parser's own English text (program output): lang="en". */
  errorIsProgram?: boolean;
  className?: string;
  children: (a: FieldA11y) => React.ReactNode;
}

/** A label, the control, then a hint or an error, wired with aria-describedby and aria-invalid. */
export function Field({ id, label, hint, error, errorIsProgram = false, className, children }: FieldProps) {
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ "aria-describedby": described, "aria-invalid": error ? true : undefined })}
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
  unit: string;
  value: string;
  onChange: (value: string) => void;
  result: AmountResult | null;
  /** "about $0.02": the amount at the seller's rate, or null. */
  usd: string | null;
  placeholder: string;
  t: ConnectText;
}

/** "Most per call" / "Most per session": whole tokens with the token's symbol, and about how many dollars that is. */
export function AmountField({ id, label, unit, value, onChange, result, usd, placeholder, t }: AmountFieldProps) {
  const hint = result?.ok ? usd : format(t.limits.example, { example: `${placeholder} ${unit}` });
  return (
    <Field
      id={id}
      label={
        <>
          {label}
          <span className="sr-only">{format(t.limits.unitSr, { unit })}</span>
        </>
      }
      hint={hint ? <span className="tabular-nums">{hint}</span> : undefined}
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
            className={cn("h-11 pr-24 font-mono text-base tabular-nums", FIELD_EDGE)}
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
  /** A small button under the text. */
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
  "data-[state=on]:border-ring data-[state=on]:bg-primary/[0.06] data-[state=on]:shadow-[inset_0_0_0_1px_hsl(var(--ring)/0.45)]",
);

/** The inside of a RADIO_CARD: the title and the dot, then an optional line. */
export function RadioCardText({ title, line }: { title: string; line?: string }) {
  return (
    <>
      <span className="flex w-full items-start justify-between gap-3">
        <span className="text-sm font-semibold leading-5 text-foreground">{title}</span>
        <span
          aria-hidden
          className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-muted-foreground/70 transition-colors duration-short [[data-state=on]_&]:border-ring"
        >
          <span className="h-2 w-2 scale-0 rounded-full bg-ring transition-transform duration-short ease-out-expo [[data-state=on]_&]:scale-100" />
        </span>
      </span>
      {line && <span className="text-xs font-normal leading-snug text-muted-foreground">{line}</span>}
    </>
  );
}

/** A small muted line under a group of fields. */
export function Small({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-pretty text-xs leading-relaxed text-muted-foreground", className)}>{children}</p>;
}
