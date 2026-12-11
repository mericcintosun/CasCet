import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SET_LIMITS_HREF, SET_LIMITS_LABEL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** Any URL without a page, inside the shared header and footer. Old links mostly hit the 308s in next.config.mjs. */
export default function NotFound() {
  return (
    <section aria-labelledby="not-found-title" className="mx-auto max-w-2xl px-4 py-24 text-center sm:px-6">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 id="not-found-title" className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-4 text-pretty text-muted-foreground">
        This address has no page. It may have moved when the site was simplified. Try one of these:
      </p>
      <ul className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <li>
          <Button asChild>
            <Link href={SET_LIMITS_HREF}>{SET_LIMITS_LABEL}</Link>
          </Button>
        </li>
        <li>
          <Button asChild variant="outline">
            <Link href="/tools">Paid tools</Link>
          </Button>
        </li>
        <li>
          <Button asChild variant="outline">
            <Link href="/sell">Sell your tools</Link>
          </Button>
        </li>
      </ul>
    </section>
  );
}
