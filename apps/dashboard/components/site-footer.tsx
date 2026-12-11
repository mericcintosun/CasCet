import Link from "next/link";
import { ExternalLink, SmartLink } from "@/components/links";
import { Logo } from "@/components/logo";
import { CLI_VERSION } from "@/lib/connect-config";
import {
  BUILDATHON,
  COHORT,
  DOCS_URL,
  GITHUB_ISSUES_URL,
  NPM_CLI_URL,
  ONCHAIN_DOC_URL,
  PARTNER_CONTACT,
  SECURITY_POLICY_URL,
  SET_LIMITS_HREF,
  SET_LIMITS_LABEL,
  TAGLINE,
  X402_MCP_SPEC_URL,
  X_HANDLE,
  X_URL,
  githubReleaseUrl,
  type TextLink,
} from "@/lib/site";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const LINK = cn("rounded-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline", FOCUS_RING);

const DEVELOPER_LINKS: TextLink[] = [
  { text: "Docs", href: DOCS_URL },
  { text: "@cascet/cli on npm", href: NPM_CLI_URL },
  { text: "x402-MCP spec", href: X402_MCP_SPEC_URL },
  { text: "On-chain deployments", href: ONCHAIN_DOC_URL },
  { text: "Security policy", href: SECURITY_POLICY_URL },
  // The release every command on the site pins, not the releases list (empty until one is published).
  { text: "Release notes", href: githubReleaseUrl(CLI_VERSION) },
];

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground">{title}</h2>
      <ul className="mt-3 space-y-2.5 text-sm">{children}</ul>
    </div>
  );
}

/**
 * The one footer of the site, rendered on every page by app/layout.tsx: the
 * logo with the tagline, three link columns (Product, Developers, Contact) and
 * a bottom line with the license and the credentials from lib/site.ts (each
 * shown only while its constant is not null).
 */
export function SiteFooter() {
  const credentials = [COHORT, BUILDATHON].filter((c): c is TextLink => c !== null);
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_3fr]">
          <div>
            <Link href="/" aria-label="CasCet home" className={cn("inline-block rounded-md", FOCUS_RING)}>
              <Logo />
            </Link>
            <p className="mt-3 text-sm text-muted-foreground">{TAGLINE}</p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-1 gap-8 sm:grid-cols-3">
            <Column title="Product">
              <li>
                <Link href={SET_LIMITS_HREF} className={LINK}>
                  {SET_LIMITS_LABEL}
                </Link>
              </li>
              <li>
                <Link href="/tools" className={LINK}>
                  Paid tools
                </Link>
              </li>
              <li>
                <Link href="/sell" className={LINK}>
                  Sell your tools
                </Link>
              </li>
            </Column>

            <Column title="Developers">
              {DEVELOPER_LINKS.map((link) => (
                <li key={link.href}>
                  <ExternalLink href={link.href} className={LINK}>
                    {link.text}
                  </ExternalLink>
                </li>
              ))}
            </Column>

            <Column title="Contact">
              <li>
                <SmartLink href={PARTNER_CONTACT.href} className={LINK}>
                  {PARTNER_CONTACT.label}
                </SmartLink>
                <p className="mt-1 text-xs text-muted-foreground">{PARTNER_CONTACT.replyTime}</p>
              </li>
              <li>
                <ExternalLink href={X_URL} className={LINK}>
                  X {X_HANDLE}
                </ExternalLink>
              </li>
              <li>
                <ExternalLink href={GITHUB_ISSUES_URL} className={LINK}>
                  GitHub issues
                </ExternalLink>
              </li>
              <li className="text-muted-foreground">
                Security reports: privately, as{" "}
                <ExternalLink href={SECURITY_POLICY_URL} className={cn(LINK, "underline")}>
                  SECURITY.md
                </ExternalLink>{" "}
                describes
              </li>
            </Column>
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Apache-2.0 · Built on Casper</p>
          {credentials.length > 0 && (
            <ul aria-label="Credentials" className="flex flex-wrap gap-x-5 gap-y-2">
              {credentials.map((credential) => (
                <li key={credential.href}>
                  <ExternalLink href={credential.href} className={LINK}>
                    {credential.text}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
