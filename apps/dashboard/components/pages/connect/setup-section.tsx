import { Suspense } from "react";
import { SectionHeading } from "@/components/shared/section-heading";
import type { ConnectDictionary } from "@/lib/i18n/en/connect";
import { Setup, SetupSkeleton, type SetupProps } from "./setup";

/**
 * #setup: the heading, then the three parts of the setup. The setup reads the link in the browser
 * (useSearchParams), so the server sends the skeleton in its place.
 */
export function SetupSection({ t, quotes, quoteTools, suggestions }: Omit<SetupProps, "t"> & { t: ConnectDictionary }) {
  return (
    <section id="setup" aria-labelledby="setup-title" className="section-y scroll-mt-16">
      <div className="site-container">
        <SectionHeading id="setup-title" title={t.steps.title} />
        <div className="mt-10 lg:mt-14">
          <Suspense fallback={<SetupSkeleton label={t.header.loading} />}>
            <Setup t={t} quotes={quotes} quoteTools={quoteTools} suggestions={suggestions} />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
