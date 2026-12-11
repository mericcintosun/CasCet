import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge taught the custom scales of tailwind.config.ts. Without it, `text-title` (a font size) and
 * `text-muted-foreground` (a color) look like two text colors to it, and cn() silently drops the size.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "display-sm", "title", "heading", "lead", "label"] }],
      duration: [{ duration: ["micro", "short", "base", "long"] }],
      ease: [{ ease: ["out-expo", "in-out-quart"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Shorten a hex key/hash for display. */
export function shortHex(hex: string, head = 6, tail = 4): string {
  if (!hex || hex.length <= head + tail + 1) return hex;
  return `${hex.slice(0, head)}…${hex.slice(-tail)}`;
}
