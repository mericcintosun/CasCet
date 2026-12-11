"use client";

import * as React from "react";
import Image from "next/image";
import * as m from "motion/react-m";
import { useScroll, useTransform } from "motion/react";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { cn } from "@/lib/utils";

/** Edge masks of globals.css: fade-l keeps the right side and fades toward the left (text sits on the left). */
export type MediaMask = "none" | "fade-b" | "fade-l" | "fade-r" | "fade-x" | "radial";

const MASK: Record<MediaMask, string> = {
  none: "",
  "fade-b": "edge-fade-b",
  "fade-l": "edge-fade-l",
  "fade-r": "edge-fade-r",
  "fade-x": "edge-fade-x",
  radial: "edge-fade-radial",
};

export interface MediaFrameProps {
  /** A file under public/, e.g. "/media/sections/limits.webp". */
  src: string;
  /** Intrinsic size of the file (next/image needs it for the aspect and the srcset). */
  width: number;
  height: number;
  /** The rendered width for the srcset, e.g. "(min-width: 1024px) 40vw, 100vw". */
  sizes: string;
  /** Every brand image is decorative: keep the default "". */
  alt?: string;
  mask?: MediaMask;
  /**
   * auto: a framed dark panel (radius, hairline ring) on the light theme and a borderless blend on the dark one.
   * always / never force one look. Default auto.
   */
  framed?: "auto" | "always" | "never";
  /** object-position of the crop, e.g. "50% 56%" (where the amber ring of limits.webp sits). */
  position?: string;
  /** Scroll parallax range in px (≤ 24 per design-v5.md). 0 = none. Off with reduced motion. */
  parallax?: number;
  /** Only the hero image may set it. */
  priority?: boolean;
  /** The frame box: set its size here (aspect-[4/3], absolute inset-0, h-full…). */
  className?: string;
  imgClassName?: string;
  /** Overlay content (a scrim, a caption, a widget) drawn over the image. */
  children?: React.ReactNode;
}

/**
 * A brand image placed as atmosphere: next/image on the always-dark stage, cropped with object-position, its edges
 * dissolved into the page with a mask, optionally drifting a few pixels with the scroll. The frame is `dark`, so
 * overlay content uses the dark tokens in both themes.
 *
 *   <MediaFrame src="/media/sections/limits.webp" width={941} height={1672} sizes="(min-width:1024px) 33vw, 100vw"
 *     position="50% 56%" mask="fade-l" className="aspect-[4/3]" />
 */
export function MediaFrame({
  src,
  width,
  height,
  sizes,
  alt = "",
  mask = "none",
  framed = "auto",
  position = "50% 50%",
  parallax = 0,
  priority = false,
  className,
  imgClassName,
  children,
}: MediaFrameProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionAfterMount();
  const drift = reduce ? 0 : parallax;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [-drift, drift]);

  return (
    <div
      ref={ref}
      className={cn(
        "dark stage relative overflow-hidden",
        framed === "always" && "rounded-2xl ring-1 ring-border",
        framed === "auto" && "rounded-2xl ring-1 ring-border dark:ring-0",
        className,
      )}
    >
      <m.div aria-hidden={alt === "" ? true : undefined} className={cn("absolute inset-x-0", MASK[mask])} style={{ top: -drift, bottom: -drift, y }}>
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          className={cn("h-full w-full object-cover", imgClassName)}
          style={{ objectPosition: position }}
        />
      </m.div>
      {children && <div className="relative h-full">{children}</div>}
    </div>
  );
}
