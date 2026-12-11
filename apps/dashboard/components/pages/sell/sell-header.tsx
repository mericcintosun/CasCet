import * as React from "react";
import { ArrowDown } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { MediaFrame } from "@/components/motion/media-frame";
import { PageHeader } from "@/components/shared/page-header";
import { renderTerm } from "@/components/shared/render-term";
import { Button } from "@/components/ui/button";
import type { SellPageView } from "@/lib/sell-page";
import { EarningsEstimator } from "./earnings-estimator";

/** sellers.webp (design-v5.md §5): filaments converging on one orb, many agents paying one seller. */
const SELLERS_IMAGE = { src: "/media/sections/sellers.webp", width: 1671, height: 941 } as const;

export interface SellHeaderProps {
  view: Pick<SellPageView, "header" | "estimator" | "ids" | "lang">;
}

/**
 * The title block of /sell: who it is for, the h1 (its <em> part quiet), one lead, the two ways in (the partner
 * offer, the do-it-yourself setup), and on the right the sellers image with the earnings estimator overlapping its
 * lower-left corner. No status tag (owner decision of 2026-12-11).
 */
export function SellHeader({ view }: SellHeaderProps) {
  const { header, estimator, ids, lang } = view;
  return (
    <PageHeader
      id="sell-title"
      // The aside (image and estimator) is taller than the title block: centre the two columns from lg, so the
      // title does not sink to the bottom under an empty band (PageHeader aligns them at the end).
      className="lg:[&_.site-grid]:items-center"
      kicker={<p className="font-mono text-label text-muted-foreground">{header.kicker}</p>}
      title={rich(header.title, { em: (s) => <span className="text-muted-foreground">{s}</span> })}
      lead={rich(header.lead, { term: renderTerm })}
      actions={
        <>
          {/* In-page anchors: plain links, so the browser scrolls and the do-it-yourself panel opens. */}
          <Button asChild size="lg" className="gap-2">
            <a href={`#${ids.apply}`}>
              {header.applyButton}
              <ArrowDown aria-hidden className="h-4 w-4" />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href={`#${ids.diy}`}>{header.diyButton}</a>
          </Button>
        </>
      }
      aside={
        <div className="relative">
          <MediaFrame
            {...SELLERS_IMAGE}
            sizes="(min-width: 1024px) 34vw, 100vw"
            position="72% 50%"
            framed="always"
            parallax={16}
            priority
            className="aspect-[16/10] w-full sm:aspect-[2/1] lg:ml-auto lg:aspect-[16/10] lg:w-[88%]"
          />
          {/* From sm the card keeps a readable width and leaves the image's right side open, as on lg. */}
          <EarningsEstimator
            t={estimator.t}
            livePrices={estimator.livePrices}
            feeLine={estimator.feeLine}
            lang={lang}
            className="relative mx-3 -mt-14 sm:mx-8 sm:-mt-24 sm:max-w-md lg:mx-0 lg:mr-auto lg:w-[88%] lg:max-w-none"
          />
        </div>
      }
    />
  );
}
