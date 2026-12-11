"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { Check, X } from "lucide-react";
import { LiveDot } from "@/components/shared/live-dot";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export interface CallPadItem {
  id: string;
  /** The MCP tool id (program text, English). */
  tool: string;
  seller: string;
  /** "5.85 WCSPR", in the page language's number format. */
  price: string;
  /** The button's accessible name ("Call get_rwa_price from Data tools for 11.7 WCSPR"). */
  label: string;
  /** Its newest outcome this session, shown as a small mark. */
  outcome?: "paid" | "refused";
}

export interface CallPadProps {
  title: string;
  calls: readonly CallPadItem[];
  /** The call travelling on the track now. */
  flyingId: string | null;
  onCall: (id: string) => void;
  className?: string;
}

/**
 * The sample calls an agent can make, as a pad of buttons: the tool, its seller and its price. A press hands the
 * call to the bridge (the track shows its path, the log its outcome). A call that is still travelling never
 * blocks the next one: the session settles it first.
 */
export function CallPad({ title, calls, flyingId, onCall, className }: CallPadProps) {
  const titleId = React.useId();
  return (
    <div className={className}>
      <p id={titleId} className="text-xs font-medium text-muted-foreground">
        {title}
      </p>
      {/* Three across only where a whole tool id fits (md, full width); two in the lg column. */}
      <ul aria-labelledby={titleId} className="mt-2.5 grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2">
        {calls.map((call) => {
          const flying = call.id === flyingId;
          return (
            <li key={call.id} className="min-w-0">
              <m.button
                type="button"
                aria-label={call.label}
                onClick={() => onCall(call.id)}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING.snappy}
                className={cn(
                  "relative flex w-full flex-col gap-1.5 rounded-lg border bg-background/60 px-3 pb-2.5 pt-2 text-left transition-colors duration-micro",
                  "hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  flying ? "border-primary/70" : "border-border",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <code lang="en" className="truncate font-mono text-[12.5px] leading-5 text-foreground">
                    {call.tool}
                  </code>
                  <CallMark flying={flying} outcome={call.outcome} />
                </span>
                <span className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate text-muted-foreground">{call.seller}</span>
                  <span className="shrink-0 font-mono tabular-nums text-foreground">{call.price}</span>
                </span>
              </m.button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The corner mark of a call button: travelling now, or its newest outcome. Decorative: the log says it in words. */
function CallMark({ flying, outcome }: { flying: boolean; outcome?: "paid" | "refused" }) {
  if (flying) return <LiveDot tone="signal" className="shrink-0" />;
  if (outcome === "paid") return <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2.5} />;
  if (outcome === "refused") return <X aria-hidden className="h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={2.5} />;
  return <span aria-hidden className="h-3.5 w-3.5 shrink-0" />;
}
