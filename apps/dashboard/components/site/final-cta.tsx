import * as React from "react";
import { Github } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { LogoMark } from "@/components/site/logo";
import { XIcon } from "@/components/site/social-icons";
import { GITHUB_URL, X_URL } from "@/lib/site";

const SOCIAL =
  "flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary";

/**
 * The old closing band (FinalCta of main's app/page.tsx): aurora glow, the logo tile, a big h2 (wrap one phrase
 * in <span className="text-gradient">), a muted line, the buttons, and the X and GitHub squares.
 * All text comes in as props; `newTab` is common.ui.newTab, `xLabel`/`githubLabel` the squares' names.
 */
export function FinalCta({
  title,
  body,
  actions,
  follow,
}: {
  title: React.ReactNode;
  body?: React.ReactNode;
  actions: React.ReactNode;
  follow?: { label: string; xLabel: string; githubLabel: string; newTab: string };
}) {
  return (
    <section className="relative overflow-hidden border-t border-border">
      <div aria-hidden className="aurora absolute inset-0 opacity-70" />
      <div className="relative mx-auto max-w-3xl px-6 py-28 text-center">
        <Reveal>
          <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/25">
            <LogoMark className="h-6 w-6" />
          </div>
          <h2 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h2>
          {body && <p className="mx-auto mt-5 max-w-xl text-pretty leading-relaxed text-muted-foreground">{body}</p>}
          <div className="mt-9 flex flex-wrap justify-center gap-3">{actions}</div>
          {follow && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <span className="mr-1 font-mono text-xs text-muted-foreground">{follow.label}</span>
              <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label={`${follow.xLabel} ${follow.newTab}`} className={SOCIAL}>
                <XIcon />
              </a>
              <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label={`${follow.githubLabel} ${follow.newTab}`} className={SOCIAL}>
                <Github aria-hidden className="h-[18px] w-[18px]" />
              </a>
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}
