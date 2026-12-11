"use client";

import * as React from "react";

/** useLayoutEffect in the browser, useEffect on the server (where layout effects do not run and React warns). */
export const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/**
 * The live height of an element, null until it is measured: the walkthrough's stage animates its own height to
 * the height of the step that opens, so the page under it glides instead of jumping.
 */
export function useMeasuredHeight<T extends HTMLElement>(): [React.RefObject<T | null>, number | null] {
  const ref = React.useRef<T>(null);
  const [height, setHeight] = React.useState<number | null>(null);
  useIsoLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, height];
}

export interface Bar {
  top: number;
  height: number;
  /** False for the first measure: the bar appears in place, and only later moves are animated. */
  ready: boolean;
}

/**
 * Where the rail's sliding bar goes: the offset and height of the list item marked `data-step={active}`, kept up to
 * date when the list's text rewraps.
 */
export function useActiveBar(listRef: React.RefObject<HTMLElement | null>, active: string): Bar | null {
  const [bar, setBar] = React.useState<Bar | null>(null);
  useIsoLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const item = list.querySelector<HTMLElement>(`[data-step="${active}"]`);
      if (item) setBar((b) => ({ top: item.offsetTop, height: item.offsetHeight, ready: b !== null }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [listRef, active]);
  return bar;
}
