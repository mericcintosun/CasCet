import * as React from "react";
import type { FlowLayout } from "@/lib/flow/geometry";

/**
 * CasCet's dashed outline: the program on the visitor's computer, holding the four rings and their checklist. An
 * HTML box under the drawing, so its top can sit a fixed number of pixels above CasCet's glyph (its label rides on
 * it in the wide drawing); the dashes are an SVG rect at its full size.
 */
export function CascetOutline({ layout }: { layout: FlowLayout }) {
  const box = layout.cascetBox;
  const unit = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute"
      style={{
        left: unit(box.x, layout.width),
        width: unit(box.width, layout.width),
        top: `calc(${unit(layout.nodes.cascet.at.y, layout.height)} - ${box.topPx}px)`,
        bottom: unit(layout.height - box.bottom, layout.height),
      }}
    >
      <svg className="absolute inset-0 h-full w-full overflow-visible text-stage-muted/50" focusable="false">
        <rect
          width="100%"
          height="100%"
          rx={16}
          fill="none"
          stroke="currentColor"
          strokeDasharray="2 6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
