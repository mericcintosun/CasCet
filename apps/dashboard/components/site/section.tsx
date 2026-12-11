import * as React from "react";
import { Reveal } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";

/**
 * The old site's section (Section() of main's app/page.tsx): a mono lime eyebrow over a semibold h2, with an
 * optional muted lead. `band` adds the alternate band (border-y, bg-card/30); `centered` is the FAQ layout.
 * Text comes in as props from the page's dictionary: this file types no words.
 */
export function Section({
  id,
  eyebrow,
  title,
  lead,
  band = false,
  centered = false,
  className,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  band?: boolean;
  centered?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const inner = (
    <div className={cn(centered ? "mx-auto max-w-3xl px-6 py-24 text-center" : "mx-auto max-w-6xl px-6 py-24", className)}>
      <Reveal className={cn(centered ? "mb-10" : "mb-12 max-w-2xl")}>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        {lead && <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">{lead}</p>}
      </Reveal>
      {children}
    </div>
  );
  return (
    <section id={id} className={cn("scroll-mt-20", band && "border-y border-border bg-card/30")}>
      {inner}
    </section>
  );
}

/** The lime icon tile (Limits, Features). size "lg" is the big-card tile, "xl" the step-detail tile. */
export function IconTile({ icon: Icon, size = "md", className }: { icon: React.ElementType; size?: "md" | "lg" | "xl"; className?: string }) {
  const box = { md: "h-9 w-9 rounded-lg", lg: "h-11 w-11 rounded-lg", xl: "h-20 w-20 rounded-2xl" }[size];
  const glyph = { md: "h-[18px] w-[18px]", lg: "h-5 w-5", xl: "h-9 w-9" }[size];
  return (
    <span className={cn("flex shrink-0 items-center justify-center bg-primary/10 text-primary ring-1 ring-primary/20", box, className)}>
      <Icon aria-hidden className={glyph} />
    </span>
  );
}

/** The lime-outlined mono tag with a pulsing dot: use it for common.facts.statusLine. Renders a div (not inside <p>). */
export function StatusTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-1 font-mono text-[11px] text-foreground",
        className,
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
      {children}
    </div>
  );
}

/** The hero's fine-print line (icon + small muted text), e.g. common.facts.securityLine with ShieldCheck. */
export function FinePrint({ icon: Icon, children, className }: { icon: React.ElementType; children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <Icon aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" />
      <span>{children}</span>
    </p>
  );
}
