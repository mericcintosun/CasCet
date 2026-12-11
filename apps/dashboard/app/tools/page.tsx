import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Paid tools for AI agents",
  description: "MCP servers that accept CasCet payments, for AI agents that pay within limits their owner sets.",
  alternates: { canonical: "/tools" },
};

/**
 * Placeholder, replaced by the /tools page track. It keeps the nav link and the
 * redirects from /status, /dashboard and /explorer from ending on a 404.
 * The real page must render id="public-test-gateway": /status redirects to it.
 */
export default function ToolsPage() {
  return (
    <section aria-labelledby="tools-title" className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 id="tools-title" className="text-3xl font-semibold tracking-tight">
        Paid tools your agent can use
      </h1>
      <p className="mt-3 text-pretty text-muted-foreground">
        MCP servers that accept CasCet payments. This page is being rebuilt.
      </p>
    </section>
  );
}
