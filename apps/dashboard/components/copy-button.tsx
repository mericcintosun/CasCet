"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

/**
 * Copies `text` to the clipboard and flips to a check for a moment, in the old look. `label` names what it
 * copies in the page's language ("the command"): the button is common.ui.copy.label, and a polite status line
 * says common.ui.copy.copied or .blocked. `disabled` blocks output that must not leave the page yet
 * (`disabledReason` says why, as the tooltip and in the accessible name). `className` can swap the colors,
 * e.g. the white-alpha classes on a terminal card.
 */
export function CopyButton({
  text,
  label,
  className,
  disabled = false,
  disabledReason,
}: {
  text: string;
  label: string;
  className?: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const { ui } = useI18n();
  const [copied, setCopied] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    if (disabled) return;
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setFailed(false);
      setCopied(true);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked (permissions, an insecure origin): the text can still be selected by hand.
      setCopied(false);
      setFailed(true);
    }
  };

  const name = disabled
    ? `${format(ui.copy.unavailable, { what: label })}${disabledReason ? `, ${disabledReason}` : ""}`
    : format(ui.copy.label, { what: label });

  return (
    <>
      <button
        type="button"
        onClick={copy}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        aria-label={name}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-md border border-border/70 bg-background/40 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border/70 disabled:hover:text-muted-foreground",
          className,
        )}
      >
        {copied ? <Check aria-hidden className="h-4 w-4 text-success" /> : <Copy aria-hidden className="h-4 w-4" />}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? format(ui.copy.copied, { what: label }) : failed ? ui.copy.blocked : ""}
      </span>
    </>
  );
}
