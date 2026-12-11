import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sell your tools to AI agents",
  description: "Put a per-call price on each tool of your MCP server, with no code changes, and get paid straight to your Casper account.",
  alternates: { canonical: "/sell" },
};

/**
 * Placeholder, replaced by the /sell page track. It keeps the nav link and the
 * redirect from /build from ending on a 404.
 * The real page must render id="do-it-yourself" (/build redirects to it) and
 * id="apply" (the design partner section).
 */
export default function SellPage() {
  return (
    <section aria-labelledby="sell-title" className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 id="sell-title" className="text-3xl font-semibold tracking-tight">
        Sell your tools to AI agents
      </h1>
      <p className="mt-3 text-pretty text-muted-foreground">
        Put a per-call price on each tool of your MCP server, with no code changes, and get paid straight to your Casper
        account.
      </p>
    </section>
  );
}
