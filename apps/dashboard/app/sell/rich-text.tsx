import * as React from "react";
import Link from "next/link";
import { ExternalLink } from "@/components/links";
import type { RichText } from "@/lib/sell-content";

const LINK = "font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary";

/** Text with links from lib/sell-content.ts: a path on this site uses next/link, another site ExternalLink. */
export function RichTextView({ text }: { text: RichText }) {
  return (
    <>
      {text.map((part, index) => {
        if (typeof part === "string") return <React.Fragment key={index}>{part}</React.Fragment>;
        return part.href.startsWith("/") ? (
          <Link key={index} href={part.href} className={LINK}>
            {part.text}
          </Link>
        ) : (
          <ExternalLink key={index} href={part.href} className={LINK}>
            {part.text}
          </ExternalLink>
        );
      })}
    </>
  );
}
