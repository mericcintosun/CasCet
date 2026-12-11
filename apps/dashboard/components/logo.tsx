import { cn } from "@/lib/utils";

/** CasCet mark: one node branching into three (vector of the brand mark in public/brand). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn("h-full w-full", className)} aria-hidden>
      <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 8.25V23.75" />
        <path d="M16 12.2C16 14.6 15.1 15.6 13.3 15.6C9.1 15.6 6.92 17.4 6.92 20.6V23.75" />
        <path d="M16 12.2C16 14.6 16.9 15.6 18.7 15.6C22.9 15.6 25.08 17.4 25.08 20.6V23.75" />
      </g>
      <g fill="currentColor">
        <circle cx="16" cy="8.25" r="3.2" />
        <circle cx="6.92" cy="23.75" r="3" />
        <circle cx="16" cy="23.75" r="3" />
        <circle cx="25.08" cy="23.75" r="3" />
      </g>
    </svg>
  );
}

/** Full lockup: mark + wordmark. */
export function Logo({
  className,
  subtitle,
  subtitleClassName,
}: {
  className?: string;
  subtitle?: string;
  /** e.g. "hidden sm:block" to drop the subtitle on phones. */
  subtitleClassName?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 p-1.5 text-primary ring-1 ring-primary/25">
        <LogoMark />
      </span>
      <span className="leading-none">
        <span className="block text-[15px] font-semibold tracking-tight">CasCet</span>
        {subtitle && (
          <span className={cn("mt-0.5 block font-mono text-[10px] text-muted-foreground", subtitleClassName)}>{subtitle}</span>
        )}
      </span>
    </span>
  );
}
