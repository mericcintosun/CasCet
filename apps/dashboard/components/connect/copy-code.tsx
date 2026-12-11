"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A command or config block with a copy button. Long lines wrap instead of
 * scrolling, so a phone shows the whole command; the copy button always copies
 * `code` exactly as given. `label` names the block for screen readers
 * ("Copy the Claude Code command").
 */
export function CopyCode({ code, label, className }: { code: string; label: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(code);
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
    <div className={cn("relative rounded-md border border-border bg-secondary/60", className)}>
      {/* break-all: a long hash wraps where the line ends, instead of pushing "-e" onto a line of its own. */}
      <pre className="whitespace-pre-wrap break-all p-3 pr-12 font-mono text-xs leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="absolute right-2 top-2 h-8 w-8"
      >
        {copied ? <Check aria-hidden className="h-4 w-4 text-success" /> : <Copy aria-hidden className="h-4 w-4" />}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Copied ${label}` : failed ? "Copying was blocked; select the text instead" : ""}
      </span>
    </div>
  );
}
