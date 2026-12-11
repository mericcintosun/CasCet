"use client";

import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui ToggleGroup in the segmented look of TabsList: a bordered track, the pressed item is the lime pill.
 * type="single" for a choice (Paid call / Refused call), type="multiple" for a set (allowed sellers, tokens).
 * Give the root an `aria-label`. `variant="outline"` makes separate chips instead of one track.
 */
const toggleGroupItemVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-short focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        segmented:
          "text-muted-foreground hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
        outline:
          "border border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground data-[state=on]:border-primary/60 data-[state=on]:bg-primary/10 data-[state=on]:text-foreground",
      },
      size: {
        sm: "h-7 px-2.5 text-xs",
        default: "h-8 px-3",
        lg: "h-10 px-4",
      },
    },
    defaultVariants: { variant: "segmented", size: "default" },
  },
);

type ItemVariants = VariantProps<typeof toggleGroupItemVariants>;
const ToggleGroupContext = React.createContext<ItemVariants>({ variant: "segmented", size: "default" });

const ToggleGroup = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root> & ItemVariants
>(({ className, variant = "segmented", size = "default", children, ...props }, ref) => (
  <ToggleGroupPrimitive.Root
    ref={ref}
    className={cn(
      "inline-flex flex-wrap items-center gap-1",
      variant === "segmented" && "rounded-lg border border-border bg-card p-1",
      className,
    )}
    {...props}
  >
    <ToggleGroupContext.Provider value={{ variant, size }}>{children}</ToggleGroupContext.Provider>
  </ToggleGroupPrimitive.Root>
));
ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName;

const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> & ItemVariants
>(({ className, variant, size, ...props }, ref) => {
  const group = React.useContext(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      ref={ref}
      className={cn(toggleGroupItemVariants({ variant: variant ?? group.variant, size: size ?? group.size }), className)}
      {...props}
    />
  );
});
ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName;

export { ToggleGroup, ToggleGroupItem, toggleGroupItemVariants };
