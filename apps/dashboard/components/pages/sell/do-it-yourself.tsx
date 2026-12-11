import * as React from "react";
import { Info } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { SectionHeading } from "@/components/shared/section-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { SellPageView } from "@/lib/sell-page";
import type { LiveRates } from "@/lib/sell-setup";
import { DiyPanel } from "./diy-panel";

const CODE = (s: string) => <code className="font-mono text-[0.92em] text-foreground">{s}</code>;

export interface DoItYourselfProps {
  id: string;
  view: Pick<SellPageView, "diy" | "wizard" | "tokens">;
  /** The public test gateway's live rates (liveRatesOf of lib/sell-setup.ts), for the form. */
  rates: LiveRates | null;
}

/**
 * #do-it-yourself (where /build redirects): the heading and what the setup needs side by side, then the framed
 * panel that holds the seller setup form, closed until it is opened.
 */
export function DoItYourself({ id, view, rates }: DoItYourselfProps) {
  const { diy } = view;
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <div className="site-grid items-end gap-y-8">
          <div className="col-span-4 md:col-span-6 lg:col-span-7">
            <SectionHeading id={titleId} title={diy.title} lead={rich(diy.lead, { code: CODE })} />
          </div>
          <div className="col-span-4 md:col-span-6 lg:col-span-5">
            <Alert role="note" className="rounded-xl bg-muted/40">
              <Info aria-hidden />
              <AlertDescription className="text-pretty text-muted-foreground">{diy.note}</AlertDescription>
            </Alert>
          </div>
        </div>
        <div className="mt-10 lg:mt-12">
          <DiyPanel anchorId={id} t={diy} file={diy.file} wizard={view.wizard} tokens={view.tokens} rates={rates} />
        </div>
      </div>
    </section>
  );
}
