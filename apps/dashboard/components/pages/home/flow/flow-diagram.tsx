import type { HomeView, refusalOutput } from "@/lib/home-view";
import type { FlowDictionary } from "@/lib/i18n/en/flow";
import { FlowSection } from "./flow-section";

export interface FlowDiagramProps {
  /** getDictionary(lang).flow */
  t: FlowDictionary;
  /** homeView(lang).how.steps: the three captions beside the diagram (You set the limits, ...). */
  steps: HomeView["how"]["steps"];
  /**
   * Not shown any more: the diagram says "Blocked" in plain words instead of the program's refusal line. Still
   * accepted so how-it-works.tsx can pass it until it drops the prop.
   */
  refusal?: ReturnType<typeof refusalOutput>;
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
