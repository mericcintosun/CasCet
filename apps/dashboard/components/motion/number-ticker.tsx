"use client";

import * as React from "react";
import { useInView, useReducedMotion } from "motion/react";
import { tween } from "@/lib/motion/tween";
import { cn } from "@/lib/utils";

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

export interface NumberTickerProps {
  value: number;
  /**
   * How a number is written, from a client component ("5.85 test WCSPR"). Server components cannot pass a
   * function: they use `locale`, `decimals`, `prefix` and `suffix` instead.
   */
  format?: (value: number) => string;
  /** Page language for the default format ("tr" writes a decimal comma). Default "en". */
  locale?: string;
  /** Fraction digits of the default format. Default 0. */
  decimals?: number;
  prefix?: string;
  suffix?: string;
  /** Where the first count starts when the ticker scrolls into view. Default 0. */
  from?: number;
  /** Milliseconds per change. Default 900. */
  duration?: number;
  className?: string;
}

/** The default format: Intl digits in the page language, between `prefix` and `suffix` ("$0,02" in Turkish). */
export function formatTickerNumber(value: number, { locale = "en", decimals = 0, prefix = "", suffix = "" } = {}): string {
  const digits = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  return `${prefix}${digits}${suffix}`;
}

/**
 * A number that counts to its value: once when it first scrolls into view (only if it was below the fold, so a
 * number on the first screen never flashes) and again on every change, from the number on screen to the new
 * one. Screen readers and the server HTML get the final text; reduced motion shows it at once.
 *
 *   <NumberTicker value={0.02} locale={lang} decimals={2} prefix="$" />           (server or client)
 *   <NumberTicker value={remaining} format={(n) => tokens(n, lang)} />          (client only)
 */
export function NumberTicker({ value, format: formatProp, locale, decimals, prefix, suffix, from = 0, duration = 900, className }: NumberTickerProps) {
  const format = formatProp ?? ((n: number) => formatTickerNumber(n, { locale, decimals, prefix, suffix }));
  const ref = React.useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const shown = React.useRef<number | null>(null); // the number on screen; null until the first count is decided
  const armed = React.useRef(false);
  const formatRef = React.useRef(format);
  formatRef.current = format;

  // Write into React's own text node, so React and the tween never fight over the DOM.
  const write = React.useCallback((n: number) => {
    const node = ref.current?.firstChild;
    if (node && node.nodeType === Node.TEXT_NODE) node.nodeValue = formatRef.current(n);
  }, []);

  // First mount: below the fold, show the start value until the ticker is seen; on screen, keep the final value.
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (reduce || !el) return;
    if (el.getBoundingClientRect().top > window.innerHeight) {
      armed.current = true;
      shown.current = from;
      write(from);
    } else {
      shown.current = value;
    }
  }, []);

  useIsoLayoutEffect(() => {
    if (reduce) {
      shown.current = value;
      return;
    }
    if (shown.current === null) return;
    if (armed.current && !inView) {
      write(shown.current); // React just rendered the final text; keep the start value until it is seen
      return;
    }
    armed.current = false;
    const start = shown.current;
    if (start === value) return;
    return tween({
      from: start,
      to: value,
      duration,
      onUpdate: (n) => {
        shown.current = n;
        write(n);
      },
    });
  }, [value, inView, reduce, duration, write]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span ref={ref} aria-hidden>
        {format(value)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
