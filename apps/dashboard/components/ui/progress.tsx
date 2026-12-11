"use client";

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Progress (role="progressbar"): the session-budget meter of the playground. `tone` colors the fill:
 * signal (lime) while there is room, warn (amber) near or at the limit. The indicator glides with the motion
 * tokens' base duration; reduced motion makes the change instant (globals.css). Name it with aria-label and give
 * a human `getValueLabel`.
 */
const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> & { tone?: "signal" | "warn" | "muted"; indicatorClassName?: string }
>(({ className, value, max = 100, tone = "signal", indicatorClassName, ...props }, ref) => {
  const ratio = value == null || max <= 0 ? 0 : Math.min(Math.max(value / max, 0), 1);
  return (
    <ProgressPrimitive.Root
      ref={ref}
      value={value}
      max={max}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn(
          "h-full w-full origin-left rounded-full transition-transform duration-base ease-out-expo motion-reduce:transition-none",
          tone === "signal" && "bg-primary",
          tone === "warn" && "bg-warning",
          tone === "muted" && "bg-muted-foreground",
          indicatorClassName,
        )}
        style={{ transform: `scaleX(${ratio})` }}
      />
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
