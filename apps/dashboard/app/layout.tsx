import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { SITE_URL as SITE } from "@/lib/site";
import "./globals.css";

const TITLE = "CasCet · Agent payments, under control";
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
  openGraph: {
    type: "website",
    url: SITE,
    siteName: "CasCet",
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: SHARE_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@cascet_xyz",
    creator: "@cascet_xyz",
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: "/og.png", alt: SHARE_IMAGE_ALT }],
  },
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
    { media: "(prefers-color-scheme: light)", color: "#faf9f2" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <SiteHeader />
          {children}
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
