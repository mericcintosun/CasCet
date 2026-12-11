"use client";

import type * as React from "react";
import { Label } from "@/components/ui/label";
import type { SetupIssue } from "@/lib/sell/setup-check";

/** Props a Field hands to its control: the error and hint it describes, and whether it is invalid. */
export interface FieldA11y {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export interface FieldProps {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: SetupIssue | null;
  children: (a: FieldA11y) => React.ReactNode;
}

/** A labelled control with its error (when there is one) and its hint under it, tied with aria-describedby. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children({ "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} lang={error.en ? "en" : undefined} className="text-[11px] leading-snug text-destructive">
          {error.message}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
