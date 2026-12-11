"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * An icon button that copies `text`, for a block that places the button itself
 * (CopyCode draws a whole block). `label` names what it copies ("the MCP
 * config"): the button is "Copy <label>", and a polite status line says
 * "Copied <label>", or that copying was blocked. `disabled` blocks output that
 * must not leave the page yet; `disabledReason` says why, in the button's name
 * and its tooltip.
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
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (permissions, an insecure origin): the text can still be selected by hand.
      setCopied(false);
      setFailed(true);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={copy}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        aria-label={disabled ? `Copy ${label}: not available${disabledReason ? `, ${disabledReason}` : ""}` : `Copy ${label}`}
        className={cn("h-8 w-8", className)}
      >
        {copied ? <Check aria-hidden className="h-4 w-4 text-success" /> : <Copy aria-hidden className="h-4 w-4" />}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Copied ${label}` : failed ? "Copying was blocked; select the text instead" : ""}
      </span>
    </>
  );
}
