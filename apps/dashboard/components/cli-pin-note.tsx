import { CLI_SPEC } from "@/lib/connect-config";
import { cn } from "@/lib/utils";

/**
 * Why the generated commands pin one exact @cascet/cli release (finding M13).
 * npm lists 0.1.0 and 0.1.1 (latest) and marks 0.1.0 deprecated. /connect
 * shows its own pin note (CLI_PIN_NOTE in lib/connect-config.ts).
 */
export function CliPinNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-[11px] leading-relaxed text-muted-foreground", className)}>
      These commands pin <code>{CLI_SPEC}</code>, the first release with the payment-path security fixes. 0.1.0 is deprecated
      on npm and ignores the allowlists and caps.
    </p>
  );
}
