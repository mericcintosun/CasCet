import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { FlowSection } from "./flow-section";
import type { FlowStep } from "./flow-steps";

export interface FlowDiagramProps {
  /** getDictionary(lang).flow */
  t: FlowDictionary;
  /** The three steps beside the diagram, in order: set the limits, the agent asks, CasCet checks (homeView(lang).how.steps). */
  steps: readonly FlowStep[];
  /** Ignored: the diagram says "Blocked" in plain words. Accepted only until how-it-works.tsx stops passing it. */
  refusal?: unknown;
  className?: string;
}

/**
 * The home page's payment flow diagram (#how-it-works): one paid call from your AI agent through CasCet (its four
 * limits) to the paid tool, with the payment recorded on Casper; or the same call blocked at the per-call limit,
 * snapping back to the agent. A paid/blocked toggle, pause and replay; each part explains itself in a one-line
 * popover; the three steps beside it follow the run. Reduced motion shows still frames. Give it the full container
 * width: it lays out its own split from 56rem of its width (container queries).
 */
export function FlowDiagram({ t, steps, className }: FlowDiagramProps) {
  return <FlowSection t={t} steps={steps} className={className} />;
}
