import { cn } from "@/lib/utils";
import { CopyAction } from "./copy-action";

export interface CommandChipProps {
  command: string;
  /** What it copies ("the key command"), for the copy button's name. */
  copyLabel: string;
  /** connect.preview.copy / .copied: the button's words. */
  copyText: string;
  copiedText: string;
  className?: string;
}

/**
 * One command on a small always-dark stage: a muted prompt, the command in lime on one line that scrolls sideways
 * (a fade at the right edge says there is more), and Copy. Program text: lang="en" on every page.
 */
export function CommandChip({ command, copyLabel, copyText, copiedText, className }: CommandChipProps) {
  return (
    <div className={cn("dark stage flex min-w-0 items-center gap-1.5 rounded-lg border border-stage-border py-1 pl-3 pr-1", className)}>
      <div className="relative min-w-0 flex-1">
        <pre
          lang="en"
          tabIndex={0}
          className="overflow-x-auto whitespace-pre rounded-sm py-2 pr-8 font-mono text-xs leading-none [scrollbar-width:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-scrollbar]:hidden"
        >
          <span aria-hidden className="select-none text-stage-muted">
            ${" "}
          </span>
          <code className="text-[#C6F94E]">{command}</code>
        </pre>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-stage to-transparent" />
      </div>
      <CopyAction text={command} label={copyLabel} copyText={copyText} copiedText={copiedText} />
    </div>
  );
}
