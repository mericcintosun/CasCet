"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SpotlightProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Radius of the light, in px. Default 260. */
  radius?: number;
}

/**
 * A surface that a soft lime light follows under the mouse (bento cells, instrument panels). The light is a CSS
 * gradient driven by two custom properties set on pointer move: no re-render, no animation loop. Keyboard focus
 * inside the surface lights it from the center. Touch and pen input are ignored. Purely visual: it adds no
 * semantics, so put headings and controls inside as usual.
 *
 *   <Spotlight className="rounded-2xl border border-border bg-card p-6">…</Spotlight>
 */
export const Spotlight = React.forwardRef<HTMLDivElement, SpotlightProps>(function Spotlight(
  { radius = 260, className, children, onPointerMove, style, ...props },
  ref,
) {
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${event.clientX - box.left}px`);
    el.style.setProperty("--spot-y", `${event.clientY - box.top}px`);
  };
  return (
    <div
      ref={ref}
      onPointerMove={move}
      style={{ ...style, ["--spot-r" as string]: `${radius}px` }}
      className={cn("group/spot relative isolate overflow-hidden", className)}
      {...props}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-0 transition-opacity duration-base ease-out-expo group-focus-within/spot:opacity-100 group-hover/spot:opacity-100"
        style={{
          background:
            "radial-gradient(var(--spot-r) circle at var(--spot-x, 50%) var(--spot-y, 50%), hsl(var(--primary) / 0.09), transparent 70%)",
        }}
      />
      {children}
    </div>
  );
});
