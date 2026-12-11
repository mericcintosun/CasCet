"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { format } from "@/lib/i18n/format";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export type CopyState = "idle" | "copied" | "failed";

/** Writes text to the clipboard: "copied" for a moment, "failed" while the browser blocks it. */
export function useCopy(resetMs = 1800) {
  const [state, setState] = React.useState<CopyState>("idle");
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = React.useCallback(
    async (text: string) => {
      window.clearTimeout(timer.current);
      try {
        await navigator.clipboard.writeText(text);
        setState("copied");
        timer.current = window.setTimeout(() => setState("idle"), resetMs);
      } catch {
        // Clipboard blocked (permissions, an insecure origin): the text can still be selected by hand.
        setState("failed");
      }
    },
    [resetMs],
  );

  return { state, copy };
}

export interface CopyActionProps {
  text: string;
  /** What it copies, in the page's language ("the Claude Code command"): common.ui.copy builds the name. */
  label: string;
  /** The visible words, from connect.preview: "Copy" and "Copied". */
  copyText: string;
  copiedText: string;
  disabled?: boolean;
  className?: string;
}

/**
 * The copy button of the setup's stages: a word and an icon that turn into "Copied" and a check on a snappy spring.
 * Both words keep their space, so the button never changes width. The accessible name starts with the visible
 * word in both languages ("Copy the key command", "Kopyala: anahtar komutu"); a polite status line says copied
 * or blocked. It sits on the always-dark stage.
 */
export function CopyAction({ text, label, copyText, copiedText, disabled = false, className }: CopyActionProps) {
  const { ui } = useI18n();
  const { state, copy } = useCopy();
  const copied = state === "copied";

  return (
    <>
      <button
        type="button"
        onClick={() => void copy(text)}
        disabled={disabled}
        aria-label={format(copied ? ui.copy.copied : ui.copy.label, { what: label })}
        className={cn(
          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-[color,background-color,border-color,transform] duration-micro active:scale-[0.98]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-stage",
          "disabled:pointer-events-none disabled:opacity-50",
          copied
            ? "border-primary/50 bg-primary/10 text-primary"
            : "border-stage-border bg-white/[0.04] text-stage-foreground hover:border-white/25 hover:bg-white/[0.08]",
          className,
        )}
      >
        <span aria-hidden className="relative grid h-3.5 w-3.5 place-items-center">
          <AnimatePresence initial={false} mode="popLayout">
            <m.span
              key={copied ? "check" : "copy"}
              initial={{ scale: 0.3, opacity: 0, rotate: copied ? -60 : 0 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.3, opacity: 0 }}
              transition={SPRING.snappy}
              className="absolute inset-0 grid place-items-center"
            >
              {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : <Copy className="h-3.5 w-3.5" />}
            </m.span>
          </AnimatePresence>
        </span>
        <span aria-hidden className="grid">
          <span className={cn("col-start-1 row-start-1", copied && "invisible")}>{copyText}</span>
          <span className={cn("col-start-1 row-start-1", !copied && "invisible")}>{copiedText}</span>
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? format(ui.copy.copied, { what: label }) : state === "failed" ? ui.copy.blocked : ""}
      </span>
    </>
  );
}
