/**
 * The motion tokens of the site (design-v5.md §4). Every animation takes its timing from here, so the site moves
 * with one voice; tailwind.config.ts carries CSS twins (ease-out-expo, ease-in-out-quart, duration-micro…long).
 * Plain data: server and client code may import it.
 */

/** Cubic-bezier curves. out: entrances. inOut: a payment travelling. standard: state changes. */
export const EASE = {
  out: [0.16, 1, 0.3, 1],
  inOut: [0.76, 0, 0.24, 1],
  standard: [0.2, 0, 0, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Durations in seconds (motion's unit). micro: hover and press. travel: one hop of a payment between two nodes. */
export const DURATION = {
  micro: 0.12,
  short: 0.2,
  base: 0.32,
  long: 0.6,
  travel: 1.4,
} as const;

/** Springs. snappy: press, toggles, the copy check. gentle: layout. snapBack: a refused payment returning (one overshoot). */
export const SPRING = {
  snappy: { type: "spring", stiffness: 420, damping: 32, mass: 0.6 },
  gentle: { type: "spring", stiffness: 180, damping: 26, mass: 1 },
  snapBack: { type: "spring", stiffness: 520, damping: 18, mass: 0.8 },
} as const;

/** Delay between siblings of a staggered entrance, in seconds; past MAX_STAGGERED items the delay stops growing. */
export const STAGGER = 0.06;
export const MAX_STAGGERED = 6;

/** How far an entrance moves, in px, and how much of an element must be visible before it plays. */
export const REVEAL = { y: 12, amount: 0.15 } as const;

/** The delay of the i-th staggered sibling, capped so a long list never waits seconds for its last item. */
export function staggerDelay(index: number, step: number = STAGGER, base = 0): number {
  return base + Math.min(Math.max(index, 0), MAX_STAGGERED - 1) * step;
}
