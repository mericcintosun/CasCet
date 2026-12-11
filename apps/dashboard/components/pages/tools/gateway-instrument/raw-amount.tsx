import { splitRaw } from "@/lib/tools-amounts";
import { cn } from "@/lib/utils";

/**
 * A raw token amount as its 402 writes it, with the token's decimal point marked: the whole digits bright, a
 * lime tick, the fraction digits quiet ("5│850000000" is 5.85). An amount whose point cannot be marked shows
 * as written. Program text, so lang="en".
 */
export function RawAmount({ raw, decimals, className }: { raw: string; decimals: number; className?: string }) {
  const parts = splitRaw(raw, decimals);
  return (
    <code lang="en" className={cn("inline-flex items-center font-mono tabular-nums", className)}>
      {parts === null ? (
        <span className="text-foreground">{raw}</span>
      ) : (
        <>
          {parts.whole && <span className="text-foreground">{parts.whole}</span>}
          {parts.fraction && (
            <>
              <span aria-hidden className="mx-[3px] inline-block h-[1.05em] w-px rounded-full bg-primary" />
              <span className="text-muted-foreground">{parts.fraction}</span>
            </>
          )}
        </>
      )}
    </code>
  );
}
