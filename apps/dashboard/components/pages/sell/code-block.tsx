import * as React from "react";
import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

/** The white-alpha CopyButton colors of the always-dark terminal (design-kit 2.3, CodeBlock). */
const TERM_COPY =
  "border-white/15 bg-white/5 text-white/70 hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

/**
 * The old "terminal plus copy" block (CodeBlock of main's components/landing/get-started.tsx): small traffic-light
 * dots, a mono title, and the code. A command renders lime; a config excerpt renders white (`tone="config"`).
 * The code is a quote of the program, so it is marked lang="en"; the title is in the page language.
 */
export function CodeBlock({
  title,
  code,
  copyLabel,
  tone = "command",
  className,
}: {
  title: string;
  code: string;
  /** What the copy button copies, in the page language; no copy button without it. */
  copyLabel?: string;
  tone?: "command" | "config";
  className?: string;
}) {
  return (
    <div className={cn("group relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[hsl(228_16%_7%)] shadow-xl", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-destructive/60" />
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-warning/60" />
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-success/60" />
          <span className="ml-2 truncate font-mono text-[11px] text-white/60">{title}</span>
        </span>
        {copyLabel ? <CopyButton text={code} label={copyLabel} className={TERM_COPY} /> : <span aria-hidden className="h-8" />}
      </div>
      <pre lang="en" tabIndex={0} className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">
        <code className={tone === "command" ? "text-[#C6F94E]" : "text-white/85"}>{code}</code>
      </pre>
    </div>
  );
}
