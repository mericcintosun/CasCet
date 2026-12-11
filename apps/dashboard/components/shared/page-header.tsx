import * as React from "react";
import { MediaFrame, type MediaMask } from "@/components/motion/media-frame";
import { cn } from "@/lib/utils";

export interface PageHeaderMedia {
  /** A brand image under public/ (design-v5.md §5): ledger.webp on /tools, branches.webp on /connect. */
  src: string;
  width: number;
  height: number;
  /** object-position of the crop. Default "70% 50%". */
  position?: string;
  /** Default fade-l: the art stays right, the title sits on the dark left. */
  mask?: MediaMask;
}

export interface PageHeaderProps {
  /** id of the h1 (the header is labelled by it). */
  id: string;
  /** The page's one h1: plain text or rich() output. */
  title: React.ReactNode;
  lead?: React.ReactNode;
  /** A small line above the title: a network Badge, a breadcrumb. Never the removed status pill. */
  kicker?: React.ReactNode;
  /** Buttons under the lead. */
  actions?: React.ReactNode;
  /** The right column from lg (5 of 12 columns): live status, the earnings estimator, a media frame. */
  aside?: React.ReactNode;
  /** A backdrop image on the right, dark theme only (light keeps clean type; put a framed MediaFrame in `aside` instead). */
  media?: PageHeaderMedia;
  className?: string;
  /** A full-width row under the title block (a preflight strip, tabs). */
  children?: React.ReactNode;
}

/**
 * The title block of /connect, /tools and /sell: an asymmetric 7/5 split on the site grid, a display-size h1,
 * one lead, actions, an optional aside and an optional brand-image backdrop, closed by a hairline. It replaces
 * the old eyebrow + h1 + paragraph block.
 *
 *   <PageHeader id="tools-title" title={t.header.title} lead={t.header.lead} kicker={<Badge …/>}
 *     aside={<LiveStatus …/>} media={{ src: "/media/sections/ledger.webp", width: 1672, height: 941 }} />
 */
export function PageHeader({ id, title, lead, kicker, actions, aside, media, className, children }: PageHeaderProps) {
  return (
    <header aria-labelledby={id} className={cn("relative isolate overflow-hidden border-b border-border", className)}>
      {media && (
        <MediaFrame
          src={media.src}
          width={media.width}
          height={media.height}
          sizes="(min-width: 1024px) 60vw, 100vw"
          position={media.position ?? "70% 50%"}
          mask={media.mask ?? "fade-l"}
          framed="never"
          className="!absolute inset-y-0 right-0 -z-10 hidden w-full opacity-60 dark:block lg:w-[60%]"
        />
      )}
      <div className="site-container">
        <div className="site-grid items-end gap-y-10 pb-14 pt-14 sm:pb-16 sm:pt-20 lg:pb-20 lg:pt-24">
          <div className="col-span-4 md:col-span-6 lg:col-span-7">
            {kicker && <div className="mb-5 flex flex-wrap items-center gap-2">{kicker}</div>}
            <h1 id={id} className="text-balance text-display-sm">
              {title}
            </h1>
            {lead && <p className="mt-5 max-w-[60ch] text-pretty text-lead text-muted-foreground">{lead}</p>}
            {actions && <div className="mt-8 flex flex-wrap items-center gap-3">{actions}</div>}
          </div>
          {aside && <div className="col-span-4 md:col-span-6 lg:col-span-5">{aside}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}
