"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button, type ButtonProps } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { useCopy } from "./copy-action";

export interface CopyButtonProps extends Pick<ButtonProps, "variant" | "size" | "className"> {
  text: string;
  /** What it copies, in the page's language ("the key command"): common.ui.copy builds the accessible name. */
  label: string;
  /** The visible words: "Copy setup" and "Copied". */
  copyText: string;
  copiedText: string;
}

/**
 * A page button that copies: its words and icon turn into "Copied" and a check on a snappy spring, both words keep
 * their space (the button never changes width), and a polite status line says copied or blocked. CopyAction is the
 * small twin that sits on the always-dark stage.
 */
export function CopyButton({ text, label, copyText, copiedText, variant, size, className }: CopyButtonProps) {
  const { ui } = useI18n();
  const { state, copy } = useCopy();
  const copied = state === "copied";
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => void copy(text)}
        aria-label={format(copied ? ui.copy.copied : ui.copy.label, { what: label })}
        className={cn("gap-2 active:scale-[0.98]", className)}
      >
        <span aria-hidden className="relative grid h-4 w-4 place-items-center">
          <AnimatePresence initial={false} mode="popLayout">
            <m.span
              key={copied ? "check" : "copy"}
              initial={{ scale: 0.3, opacity: 0, rotate: copied ? -60 : 0 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.3, opacity: 0 }}
              transition={SPRING.snappy}
              className="absolute inset-0 grid place-items-center"
            >
              {copied ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <Copy className="h-4 w-4" />}
            </m.span>
          </AnimatePresence>
        </span>
        <span aria-hidden className="grid text-left">
          <span className={cn("col-start-1 row-start-1", copied && "invisible")}>{copyText}</span>
          <span className={cn("col-start-1 row-start-1", !copied && "invisible")}>{copiedText}</span>
        </span>
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? format(ui.copy.copied, { what: label }) : state === "failed" ? ui.copy.blocked : ""}
      </span>
    </>
  );
}
