"use client";

import * as React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface HoverPopoverProps {
  /** What the trigger button shows: a word (glossary), a node of a diagram, an info icon. */
  trigger: React.ReactNode;
  /** The popover body. Keep it to one or two sentences. */
  children: React.ReactNode;
  /** Accessible name when the trigger shows no text (an icon); otherwise its text names it. */
  triggerLabel?: string;
  triggerClassName?: string;
  contentClassName?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  /** Milliseconds the mouse must rest on the trigger before it opens. Default 160. */
  openDelay?: number;
  /** Milliseconds before it closes once the mouse has left trigger and popover. Default 140. */
  closeDelay?: number;
}

/**
 * A popover that opens on hover for mouse users and on click, tap, Enter or Space for everyone else, so an
 * explanation is never mouse-only (Radix HoverCard is). Hover opens it without moving focus; a press pins it and
 * moves focus into it; Escape or a click outside closes it and returns focus to the trigger. The trigger is a
 * real <button> with aria-expanded and aria-controls.
 *
 *   <HoverPopover trigger={t.nodes.bridge.label} triggerClassName="…">{t.nodes.bridge.note}</HoverPopover>
 */
export function HoverPopover({
  trigger,
  children,
  triggerLabel,
  triggerClassName,
  contentClassName,
  side = "top",
  align = "center",
  openDelay = 160,
  closeDelay = 140,
}: HoverPopoverProps) {
  const [open, setOpen] = React.useState(false);
  // Opened by a press (focus moves in and goes back on close), not by hover. A ref: the close-focus handler
  // runs after the state update and must still see how the popover was opened.
  const pinned = React.useRef(false);
  const timer = React.useRef<number | undefined>(undefined);

  const clear = () => window.clearTimeout(timer.current);
  React.useEffect(() => clear, []);

  const hoverOpen = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || pinned.current) return;
    clear();
    timer.current = window.setTimeout(() => setOpen(true), openDelay);
  };
  const hoverClose = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || pinned.current) return;
    clear();
    timer.current = window.setTimeout(() => setOpen(false), closeDelay);
  };

  const onOpenChange = (next: boolean) => {
    clear();
    setOpen(next);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        type="button"
        aria-label={triggerLabel}
        onPointerEnter={hoverOpen}
        onPointerLeave={hoverClose}
        onClick={(event) => {
          // Radix toggles on click; a click on a hover-opened popover pins it instead of closing it.
          event.preventDefault();
          clear();
          if (open && !pinned.current) pinned.current = true;
          else {
            pinned.current = !open;
            setOpen(!open);
          }
        }}
        className={cn(
          "rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          triggerClassName,
        )}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        onPointerEnter={(event) => event.pointerType === "mouse" && clear()}
        onPointerLeave={hoverClose}
        // A hover-opened popover leaves focus where it is, and gives none back when it closes.
        onOpenAutoFocus={(event) => {
          if (!pinned.current) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (!pinned.current) event.preventDefault();
          pinned.current = false;
        }}
        className={contentClassName}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
