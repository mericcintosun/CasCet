import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { SITE_URL as SITE, TAGLINE, X_HANDLE } from "@/lib/site";
import "./globals.css";

const TITLE = `CasCet · ${TAGLINE}`;
const DESCRIPTION =
  "CasCet lets AI agents pay for MCP tools on Casper, one call at a time over x402, within spending limits you set: which sellers, which tokens, how much per call and per session.";
const SHARE_DESCRIPTION =
  "Let your AI agent pay, without losing control. Pay-per-call MCP tools on Casper over x402, within limits you set.";
const SHARE_IMAGE_ALT = "CasCet: let your AI agent pay, without losing control";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: "CasCet",
  title: { default: TITLE, template: "%s · CasCet" },
  description: DESCRIPTION,
  keywords: [
    "x402",
    "MCP",
    "Model Context Protocol",
    "Casper",
    "Casper Network",
    "AI agents",
    "agentic payments",
    "micropayments",
    "spending limits",
    "agent budgets",
    "machine-to-machine",
    "CEP-18",
    "DeFi",
    "RWA",
    "on-chain payments",
  ],
  authors: [{ name: "Meriç Cintosun", url: "https://github.com/mericcintosun" }],
  creator: "Meriç Cintosun",
  publisher: "CasCet",
  category: "technology",
  formatDetection: { email: false, telephone: false, address: false },
  // No site-wide canonical: inherited by every page, it pointed them all at the home page (L93).
  // Each page sets its own.
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  // No og:url here for the same reason (L93): a page that sets no openGraph of its own would
  // otherwise share as the home page. Every page sets its own with pageMetadata (lib/page-metadata.ts).
  openGraph: {
    type: "website",
    siteName: "CasCet",
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: SHARE_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    site: X_HANDLE,
    creator: X_HANDLE,
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: "/og.png", alt: SHARE_IMAGE_ALT }],
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
    { media: "(prefers-color-scheme: light)", color: "#faf9f2" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="flex min-h-screen flex-col font-sans">
        {/* First focusable element on every page (WCAG 2.4.1). */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg"
        >
          Skip to content
        </a>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <SiteHeader />
          {/* The page's only <main>: pages render their sections inside it and never a <main> of their own. */}
          <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
            {children}
          </main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
