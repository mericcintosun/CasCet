import { cn } from "@/lib/utils";

/**
 * CasCet mark: one node branching into three. Same geometry as public/brand/logo-mark.svg and app/icon.svg:
 * stroked stem and arms, filled flares where the arms leave the stem, four nodes.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn("h-full w-full", className)} aria-hidden>
      <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 8.56V23.67" />
        <path d="M16 13.1C16 14.5 13.83 16.18 12.44 16.18C8.91 16.18 6.91 18.82 6.91 21.33V23.67" />
        <path d="M16 13.1C16 14.5 18.17 16.18 19.56 16.18C23.09 16.18 25.09 18.82 25.09 21.33V23.67" />
      </g>
      <g fill="currentColor">
        <path d="M15.15 12.58C15.15 13.77 13.8 15.33 12.44 15.33V16.18C13.83 16.18 16 14.5 16 13.1V12.58Z" />
        <path d="M16.85 12.58C16.85 13.77 18.2 15.33 19.56 15.33V16.18C18.17 16.18 16 14.5 16 13.1V12.58Z" />
        <circle cx="16" cy="8.56" r="3.2" />
        <circle cx="6.91" cy="23.67" r="3" />
        <circle cx="16" cy="23.67" r="3" />
        <circle cx="25.09" cy="23.67" r="3" />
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
