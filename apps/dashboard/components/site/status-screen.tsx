import * as React from "react";
import { MediaFrame } from "@/components/motion/media-frame";
import { SearchButton } from "./search-button";

export interface StatusScreenProps {
  /** "404": the mono line above the title. */
  code?: string;
  title: string;
  body: string;
  /** The buttons under the body. */
  actions: React.ReactNode;
}

/**
 * The 404 and error pages (design-v5.md §9 Chrome): on the site grid, 7/5 from lg. Left: the mono status code, the
 * display title, one line, the buttons, and the search button with its ⌘K key cap. Right: branches.webp framed at 2:1
 * (a branch that leads somewhere else). It renders a <section>: the layout owns <main id="main">.
 */
export function StatusScreen({ code, title, body, actions }: StatusScreenProps) {
  return (
    <section aria-labelledby="status-title" className="site-container">
      <div className="site-grid items-center gap-y-12 py-16 sm:py-24 lg:py-32">
        <div className="col-span-4 md:col-span-6 lg:col-span-7 lg:pr-8">
          {code && (
            <p className="mb-4 font-mono text-label text-primary" lang="en">
              {code}
            </p>
          )}
          <h1 id="status-title" className="text-balance text-display-sm">
            {title}
          </h1>
          <p className="mt-5 max-w-[52ch] text-pretty text-lead text-muted-foreground">{body}</p>
          <div className="mt-9 flex flex-wrap items-center gap-3">{actions}</div>
          <div className="mt-10 max-w-sm border-t border-border pt-6">
            <SearchButton long className="h-10 w-full" />
          </div>
        </div>
        <div className="col-span-4 md:col-span-6 lg:col-span-5">
          <MediaFrame
            src="/media/sections/branches.webp"
            width={1774}
            height={887}
            sizes="(min-width: 1024px) 40vw, 100vw"
            framed="always"
            className="aspect-[2/1]"
          />
        </div>
      </div>
    </section>
  );
}
