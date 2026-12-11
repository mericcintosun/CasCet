import * as React from "react";
import { SectionHeading } from "@/components/shared/section-heading";
import type { SellPageView } from "@/lib/sell-page";
import type { LiveRates } from "@/lib/sell-setup";
import { DiyPanel } from "./diy-panel";

export interface DoItYourselfProps {
  id: string;
  view: Pick<SellPageView, "diy" | "wizard" | "tokens">;
  /** The public test gateway's live rates (liveRatesOf of lib/sell-setup.ts), for the form. */
  rates: LiveRates | null;
}

/**
 * #do-it-yourself (where /build redirects): a heading and one plain line, then the one disclosure ("Show setup
 * details") that holds the developer setup form, closed until it is opened.
 */
export function DoItYourself({ id, view, rates }: DoItYourselfProps) {
  const { diy } = view;
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <SectionHeading id={titleId} title={diy.title} lead={diy.lead} />
        <div className="mt-10 lg:mt-12">
          <DiyPanel anchorId={id} t={diy} wizard={view.wizard} tokens={view.tokens} rates={rates} />
        </div>
      </div>
    </section>
  );
}
