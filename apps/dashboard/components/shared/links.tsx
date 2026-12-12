"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils";

export interface ExternalLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel"> {
  href: string;
  /** Show the external-link icon after the text. Default true. */
  icon?: boolean;
}

/**
 * A link to another site. It opens in a new tab with rel="noopener noreferrer",
 * shows an external-link icon and tells screen readers "(opens in a new tab)"
 * in the page's language (common.ui.newTab). With an `aria-label`, put that
 * hint in the label yourself.
 */
export const ExternalLink = React.forwardRef<HTMLAnchorElement, ExternalLinkProps>(function ExternalLink(
  { href, icon = true, className, children, ...props },
  ref,
) {
  const { ui } = useI18n();
  return (
    <a ref={ref} href={href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex items-center gap-1", className)} {...props}>
      {children}
      {icon && <ExternalLinkIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      <span className="sr-only"> {ui.newTab}</span>
    </a>
  );
});

export interface SmartLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  /** For an http(s) link: show the external-link icon. Default true. */
  icon?: boolean;
}

/**
 * Picks the right element for `href`: next/link for a path on this site ("/…"
 * or "#…"), in the page's language ("/sell#apply" is "/tr/sell#apply" on a
 * Turkish page), ExternalLink for http(s), and a plain <a> for anything else
 * (mailto:). Use it for links whose target is a pending owner decision, such as
 * PARTNER_CONTACT.href, so changing the constant never needs a page edit.
 * Works inside <Button asChild>.
 */
export const SmartLink = React.forwardRef<HTMLAnchorElement, SmartLinkProps>(function SmartLink({ href, icon, ...props }, ref) {
  const { lang } = useI18n();
  if ((href.startsWith("/") && !href.startsWith("//")) || href.startsWith("#")) {
    return <Link ref={ref} href={localizedHref(lang, href)} {...props} />;
  }
  if (/^https?:\/\//i.test(href)) return <ExternalLink ref={ref} href={href} icon={icon} {...props} />;
  return <a ref={ref} href={href} {...props} />;
});
