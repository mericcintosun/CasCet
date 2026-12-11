import Link from "next/link";
import { ArrowRight, Github } from "lucide-react";
import { ExternalLink } from "@/components/links";
import { Button } from "@/components/ui/button";
import { CLOSING_LINE, GITHUB_URL, SET_LIMITS_HREF, SET_LIMITS_LABEL } from "@/lib/site";

/** Section 7: the approved closing line, then the buyer's button and the code. The shared footer follows. */
export function ClosingBand() {
  return (
    <section aria-labelledby="closing-title" className="border-t border-border bg-secondary">
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <h2 id="closing-title" className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {CLOSING_LINE}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-pretty leading-relaxed text-muted-foreground">
          Choose who it may pay, in which token and how much. Then let it buy the tools it needs, one call at a time.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href={SET_LIMITS_HREF}>
              {SET_LIMITS_LABEL}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <ExternalLink href={GITHUB_URL}>
              <Github className="h-4 w-4" aria-hidden />
              Read the code
            </ExternalLink>
          </Button>
        </div>
      </div>
    </section>
  );
}
