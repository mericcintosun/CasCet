"use client";

import type { HomeView, refusalOutput } from "@/lib/home-view";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { cn } from "@/lib/utils";

export interface FlowDiagramProps {
  /** getDictionary(lang).flow */
  t: FlowDictionary;
  /** homeView(...).how.steps: the three captions ({ tag, title, body }) synced with the diagram. */
  steps: HomeView["how"]["steps"];
  /** refusalOutput() of lib/home-view.ts: the bridge's refusal lines, English program output (lang="en"). */
  refusal: ReturnType<typeof refusalOutput>;
  className?: string;
}

const NODES = ["agent", "bridge", "gateway", "seller"] as const;

/**
 * STUB from the design lead (feat/site-v5-base), filled by the home builder: the payment flow diagram of
 * design-v5.md (home §2, #how-it-works): Beam along the node path, the four limit rings on the bridge,
 * paid/refused ToggleGroup, HoverPopover notes, the Casper rail. Until then it renders the nodes in order.
 */
export function FlowDiagram({ t, steps, refusal, className }: FlowDiagramProps) {
  return (
    <figure
      aria-label={t.label}
      data-steps={steps.length}
      className={cn("rounded-xl border border-dashed border-border p-6", className)}
    >
      <ol className="flex flex-wrap items-center gap-3 text-sm">
        {NODES.map((node) => (
          <li key={node} className="rounded-md border border-border px-3 py-1.5 text-foreground">
            {t.nodes[node].label}
          </li>
        ))}
      </ol>
      <figcaption lang="en" className="mt-4 whitespace-pre-wrap font-mono text-xs text-muted-foreground">
        {refusal.refused}
        {refusal.refusedDetail}
      </figcaption>
    </figure>
  );
}
