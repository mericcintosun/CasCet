import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

/** The always-dark copy button colors of the old terminal blocks (fixed colors, not theme tokens). */
export const TERMINAL_COPY_CLASSES =
  "border-white/15 bg-white/5 text-white/70 hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

/** Program text, the same in every language. */
export const TERMINAL_TITLE = "terminal";

/**
 * The old CodeBlock (main's components/landing/get-started.tsx): an always-dark terminal with small traffic
 * lights, a mono title and a copy button. Long lines wrap, so a phone shows the whole command; the button copies
 * `code` exactly. `tone` "command" is the old lime command color, "plain" the white text for config files.
 * Commands and configs are program text: the block is lang="en" on every page.
 */
export function TerminalCode({
  code,
  copyLabel,
  title = TERMINAL_TITLE,
  tone = "command",
  className,
}: {
  code: string;
  copyLabel: string;
  title?: string;
  tone?: "command" | "plain";
  className?: string;
}) {
  return (
    <div className={cn("relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[hsl(228_16%_7%)]", className)}>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-warning/60" />
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success/60" />
          <span aria-hidden className="ml-2 font-mono text-[11px] text-white/60">
            {title}
          </span>
        </span>
        <CopyButton text={code} label={copyLabel} className={TERMINAL_COPY_CLASSES} />
      </div>
      <pre
        lang="en"
        className={cn(
          "max-h-[24rem] overflow-auto whitespace-pre-wrap break-all p-4 font-mono text-[11.5px] leading-relaxed",
          tone === "command" ? "text-[#C6F94E]" : "text-white/85",
        )}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
