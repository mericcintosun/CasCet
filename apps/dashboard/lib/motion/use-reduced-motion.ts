import * as React from "react";
import { useReducedMotion } from "motion/react";

/**
 * The visitor's reduced-motion setting for render output: false on the server and in the first client render,
 * the real setting once the component has mounted. motion's useReducedMotion reads the media query during the
 * first client render, so a component that renders differently with it breaks hydration for those visitors.
 * Effects can keep using motion's useReducedMotion directly (they run after hydration).
 */
export function useReducedMotionAfterMount(): boolean {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted && reduce === true;
}
