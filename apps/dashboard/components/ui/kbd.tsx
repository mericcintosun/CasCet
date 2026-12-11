import * as React from "react";
import { cn } from "@/lib/utils";

/** shadcn/ui Kbd: a keyboard key hint (⌘K in the header search button and the palette). Decorative hints get aria-hidden. */
function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 select-none items-center justify-center gap-0.5 rounded border border-border bg-muted px-1 font-mono text-[11px] font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
