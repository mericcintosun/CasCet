"use client";

import * as React from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { DURATION, EASE } from "@/lib/motion/tokens";

/**
 * Mounted once in app/[lang]/layout.tsx. LazyMotion loads only the DOM animation features (strict: a `motion.*`
 * component throws, use `m.*` from "motion/react-m"), and MotionConfig honours the visitor's reduced-motion
 * setting for every animation: transforms and layout jumps become instant, opacity still fades.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: DURATION.base, ease: EASE.standard }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
