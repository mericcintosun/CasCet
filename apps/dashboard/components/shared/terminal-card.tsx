import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The old site's always-dark terminal card (RefusalCard and CodeCard of main's app/page.tsx): traffic-light
 * dots, a muted title, and a <pre><code> body. Pass the lines as children, colored with the TERM classes.
 */
export function TerminalCard({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "h-full overflow-hidden rounded-xl border border-white/10 bg-[hsl(228_16%_7%)] font-mono text-[13px] leading-relaxed shadow-xl",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
        <span aria-hidden className="h-3 w-3 rounded-full bg-destructive/70" />
        <span aria-hidden className="h-3 w-3 rounded-full bg-warning/70" />
        <span aria-hidden className="h-3 w-3 rounded-full bg-success/70" />
        {title && <span className="ml-2 text-xs text-white/60">{title}</span>}
      </div>
      <pre className="overflow-x-auto p-5 text-white/80">
        <code>{children}</code>
      </pre>
    </div>
  );
}

/** Line colors of the terminal card, as on the old site. */
export const TERM = {
  comment: "text-white/60",
  value: "text-[#C6F94E]",
  request: "text-amber-300",
  refused: "text-red-400",
  ok: "text-emerald-400",
} as const;
