"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { Check, X } from "lucide-react";
import { LiveDot } from "@/components/shared/live-dot";
import { SPRING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

export interface CallPadItem {
  id: string;
  /** The tool, in plain words ("Gold price"). */
  tool: string;
  /** Who sells it and the token it asks for ("Data tools · WCSPR"). */
  detail: string;
  /** "$0.02", in the page language's number format. */
  price: string;
  /** The button's accessible name ("Call Gold price from Data tools: $0.02, paid in WCSPR"). */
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
 * The sample calls an agent can make, as a pad of buttons: the tool and its price, the seller and the token. A
 * press sends the call through the four checks (the track shows its path, the list under it the outcome). A call
 * that is still travelling never blocks the next one: the session settles it first.
 */
export function CallPad({ title, calls, flyingId, onCall, className }: CallPadProps) {
  const titleId = React.useId();
  return (
    <div className={className}>
      <p id={titleId} className="text-xs font-medium text-muted-foreground">
        {title}
      </p>
      <ul aria-labelledby={titleId} className="mt-2.5 grid gap-2 sm:grid-cols-2">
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
                  "relative flex w-full flex-col gap-1 rounded-lg border bg-background/60 px-3.5 py-2.5 text-left transition-colors duration-micro",
                  "hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  flying ? "border-primary/70" : "border-border",
                )}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium leading-5 text-foreground">{call.tool}</span>
                  <span className="shrink-0 font-mono text-sm tabular-nums leading-5 text-foreground">{call.price}</span>
                </span>
                <span className="flex items-center justify-between gap-3 text-xs leading-5 text-muted-foreground">
                  <span className="truncate">{call.detail}</span>
                  <CallMark flying={flying} outcome={call.outcome} />
                </span>
              </m.button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The corner mark of a call button: travelling now, or its newest outcome. Decorative: the list says it in words. */
function CallMark({ flying, outcome }: { flying: boolean; outcome?: "paid" | "refused" }) {
  if (flying) return <LiveDot tone="signal" className="shrink-0" />;
  if (outcome === "paid") return <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2.5} />;
  if (outcome === "refused") return <X aria-hidden className="h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={2.5} />;
  return <span aria-hidden className="h-3.5 w-3.5 shrink-0" />;
}
