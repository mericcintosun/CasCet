import type * as React from "react";
import { flowExample } from "@/lib/flow/example";
import type { HomeView, refusalOutput } from "@/lib/home-view";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { FlowSection } from "./flow-section";

export interface FlowDiagramProps {
  /** getDictionary(lang).flow */
  t: FlowDictionary;
  /** homeView(...).how.steps: the three captions ({ tag, title, body }) synced with the diagram. */
  steps: HomeView["how"]["steps"];
  /** refusalOutput() of lib/home-view.ts: the bridge's refusal lines, English program output (lang="en"). */
  refusal: ReturnType<typeof refusalOutput>;
  /**
   * Optional: the section's heading (a SectionHeading). From a 56rem-wide diagram it sits above the steps in the
   * left column of the 4/8 split; narrower, above the stage. Without it, put the heading above the FlowDiagram.
   */
  heading?: React.ReactNode;
  className?: string;
}

/**
 * The home page's payment flow diagram (design-v5.md home §2, #how-it-works): one paid tool call from the agent
 * through the CasCet bridge (four limit rings) to the gateway and the seller, with the settlement dropping to
 * Casper through the facilitator; or the same call refused at the per-call ring, snapping back to the agent while
 * the bridge's exact refusal line types under the canvas. A paid/refused toggle, pause and replay; each node
 * explains itself in a popover on hover, keyboard focus and tap; the three steps beside it follow the phases and
 * replay from a step when clicked. Reduced motion shows still frames. Give it the full container width: it lays
 * out its own 12-column split from 56rem of its width (container queries).
 *
 * A server component: it reads the example's numbers from lib/home-content (lib/flow/example.ts) and hands plain
 * data to the client half (flow-section.tsx).
 */
export function FlowDiagram({ t, steps, refusal, heading, className }: FlowDiagramProps) {
  // Program output on one line; the stage wraps it where it needs to (refusalOutput breaks it for a 36-column card).
  const line = `${refusal.refused}${refusal.refusedDetail}`.replace(/\s+/g, " ").trim();
  return <FlowSection t={t} steps={steps} refusal={line} example={flowExample()} heading={heading} className={className} />;
}
