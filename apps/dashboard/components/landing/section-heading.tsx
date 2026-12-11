import { cn } from "@/lib/utils";

/**
 * The top of a homepage section: an optional eyebrow, the section's one <h2>
 * and an optional lead. `id` goes on the <h2>, so the <section> can name
 * itself with aria-labelledby.
 */
export function SectionHeading({
  id,
  eyebrow,
  title,
  children,
  className,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  /** The lead, under the heading. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{eyebrow}</p>}
      <h2 id={id} className={cn("text-balance text-3xl font-semibold tracking-tight sm:text-4xl", eyebrow && "mt-3")}>
        {title}
      </h2>
      {children && <div className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{children}</div>}
    </div>
  );
}
