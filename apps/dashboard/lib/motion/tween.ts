/**
 * A tiny number tween for counters (components/motion/number-ticker.tsx): no motion values, no re-renders, it
 * writes through `onUpdate`. The pure parts (easing, interpolation, the value at a given time) are exported and
 * tested; `tween` drives them with requestAnimationFrame and returns a cancel function.
 */

/** The cubic-bezier [0.16, 1, 0.3, 1] family's closed-form cousin: fast start, long soft landing. */
export function easeOutExpo(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(2, -10 * t);
}

/** The value between `from` and `to` at eased progress `p` (0..1, clamped). */
export function interpolate(from: number, to: number, p: number): number {
  const clamped = Math.min(Math.max(p, 0), 1);
  return from + (to - from) * clamped;
}

/** The tween's value `elapsed` ms after it started. At or after `duration` it is exactly `to`. */
export function tweenValueAt(from: number, to: number, elapsed: number, duration: number, ease: (t: number) => number = easeOutExpo): number {
  if (duration <= 0 || elapsed >= duration) return to;
  return interpolate(from, to, ease(elapsed / duration));
}

export interface TweenOptions {
  from: number;
  to: number;
  /** Milliseconds. 0 jumps straight to `to`. */
  duration: number;
  ease?: (t: number) => number;
  onUpdate: (value: number) => void;
  onDone?: () => void;
}

/** Runs a tween on animation frames. Returns a function that stops it (the last written value stays). */
export function tween({ from, to, duration, ease = easeOutExpo, onUpdate, onDone }: TweenOptions): () => void {
  if (duration <= 0 || from === to || typeof requestAnimationFrame !== "function") {
    onUpdate(to);
    onDone?.();
    return () => {};
  }
  let frame = 0;
  let start: number | null = null;
  const step = (now: number) => {
    if (start === null) start = now;
    const elapsed = now - start;
    onUpdate(tweenValueAt(from, to, elapsed, duration, ease));
    if (elapsed < duration) frame = requestAnimationFrame(step);
    else onDone?.();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
