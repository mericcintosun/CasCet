"use client";

import type * as React from "react";
import { CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/shared/copy-button";

/** Inline program text (a command, a file name, an address): mono, the same in every language. */
export const inlineCode = (s: string) => <code className="font-mono text-foreground">{s}</code>;

/** The part of a hint that stands out. */
export const strongText = (s: string) => <span className="text-foreground">{s}</span>;

/** Card titles are headings, one level below the accordion item that holds the form on /sell (an h3). */
export function CardHeading({ children }: { children: React.ReactNode }) {
  return (
    <CardTitle className="text-base">
      <h4>{children}</h4>
    </CardTitle>
  );
}

/** A command block with its copy button (the old app-card pattern of /build and /connect). */
export function CommandBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="relative">
      {/* bg-card: a long command scrolls under the button without showing through it. */}
      <div className="absolute right-2 top-2 rounded-md bg-card">
        <CopyButton text={code} label={label} />
      </div>
      <pre lang="en" tabIndex={0} className="overflow-x-auto rounded-lg border bg-background/50 p-3 pr-12 font-mono text-[11.5px] leading-relaxed">
        {code}
      </pre>
    </div>
  );
}
