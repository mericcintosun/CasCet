"use client";

import * as React from "react";
import * as m from "motion/react-m";
import { useInView, useReducedMotion } from "motion/react";
import { DURATION, EASE, REVEAL, STAGGER, staggerDelay } from "@/lib/motion/tokens";

const TAGS = {
  div: m.div,
  section: m.section,
  article: m.article,
  header: m.header,
  figure: m.figure,
  ul: m.ul,
  ol: m.ol,
  li: m.li,
  dl: m.dl,
  p: m.p,
  span: m.span,
} as const;

export type RevealTag = keyof typeof TAGS;

export interface RevealProps {
  /** The element to render. Default "div". */
  as?: RevealTag;
  /** Seconds to wait once it is in view (RevealGroup sets it from the item's index). */
  delay?: number;
  /** Distance it rises, in px. */
  y?: number;
  /** Share of the element that must be visible before it plays (0..1). */
  amount?: number;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children?: React.ReactNode;
}

type Phase = "idle" | "armed" | "shown";

/**
 * Fades and lifts its content in the first time it scrolls into view (design-v5.md §4). The server HTML is
 * visible: only an element that is still below the fold when it mounts is hidden ("armed") and then shown, so
 * no-JS visitors, crawlers and the first screen never wait for it. With reduced motion it never arms.
 *
 *   <Reveal as="li" delay={0.06}>…</Reveal>
 */
export function Reveal({ as = "div", delay = 0, y = REVEAL.y, amount = REVEAL.amount, children, ...rest }: RevealProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [phase, setPhase] = React.useState<Phase>("idle");
  const inView = useInView(ref, { once: true, amount });

  React.useEffect(() => {
    if (reduce) return;
    const el = ref.current;
    if (el && el.getBoundingClientRect().top > window.innerHeight * 0.92) setPhase("armed");
  }, [reduce]);

  React.useEffect(() => {
    if (inView && phase === "armed") setPhase("shown");
  }, [inView, phase]);

  const Component = TAGS[as] as typeof m.div;
  const hidden = phase === "armed";
  return (
    <Component
      ref={ref}
      initial={false}
      animate={hidden ? { opacity: 0, y } : { opacity: 1, y: 0 }}
      transition={phase === "shown" ? { duration: DURATION.long, ease: EASE.out, delay } : { duration: 0 }}
      {...rest}
    >
      {children}
    </Component>
  );
}

export interface RevealGroupProps {
  /** The wrapper element. Default "div"; use "ul" with itemAs "li" for lists. */
  as?: RevealTag;
  /** Each child is wrapped in a Reveal of this element. Default "div". */
  itemAs?: RevealTag;
  /** Seconds between two items (capped after six items). */
  stagger?: number;
  /** Seconds before the first item. */
  delay?: number;
  className?: string;
  itemClassName?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children: React.ReactNode;
}

/**
 * A staggered entrance: every child gets its own Reveal with a growing delay.
 *
 *   <RevealGroup as="ul" itemAs="li" className="grid gap-6 lg:grid-cols-3">{items.map(…)}</RevealGroup>
 */
export function RevealGroup({ as = "div", itemAs = "div", stagger = STAGGER, delay = 0, className, itemClassName, children, ...rest }: RevealGroupProps) {
  const Wrapper = as;
  return (
    <Wrapper className={className} {...rest}>
      {React.Children.toArray(children).map((child, i) => (
        <Reveal key={React.isValidElement(child) && child.key != null ? child.key : i} as={itemAs} delay={staggerDelay(i, stagger, delay)} className={itemClassName}>
          {child}
        </Reveal>
      ))}
    </Wrapper>
  );
}
