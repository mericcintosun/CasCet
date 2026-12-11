"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ConnectStepId } from "@/lib/connect-form";
import { DURATION, EASE } from "@/lib/motion/tokens";

/** The id of the step panel (the step list's buttons control it). */
export const STEP_PANEL_ID = "setup-step-panel";

/** The id of a step's heading: the panel is labelled by it, and Next / Back move the focus to it. */
export const stepTitleId = (step: ConnectStepId) => `step-${step}-title`;

/** A request to put the focus on an element of a step once that step shows: its heading, or a field. */
export interface FocusRequest {
  step: ConnectStepId;
  id: string;
  /** A new number for every request, so asking twice for the same field still moves the focus. */
  seq: number;
}

export interface StepPanelProps {
  step: ConnectStepId;
  /** "Step 2 of 5". */
  count: string;
  title: string;
  lead: string;
  focus: FocusRequest | null;
  /** Back / Next, under the step (it does not move with the step's content). */
  footer: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The open step: its count, heading, lead and fields. A step change crossfades the content with a short rise (calm
 * and instant with reduced motion); the panel keeps its id, so the step list's aria-controls stays valid.
 */
export function StepPanel({ step, count, title, lead, focus, footer, children }: StepPanelProps) {
  return (
    <section id={STEP_PANEL_ID} aria-labelledby={stepTitleId(step)} className="flex min-w-0 flex-col p-5 sm:p-7">
      <div className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: DURATION.short, ease: EASE.out } }}
            exit={{ opacity: 0, y: -4, transition: { duration: DURATION.micro, ease: EASE.standard } }}
          >
            <FocusOnRequest step={step} request={focus} />
            <p className="font-mono text-label tabular-nums text-muted-foreground">{count}</p>
            <h3 id={stepTitleId(step)} tabIndex={-1} className="mt-2 text-balance text-heading outline-none">
              {title}
            </h3>
            <p className="mt-2 max-w-[60ch] text-pretty text-sm leading-relaxed text-muted-foreground">{lead}</p>
            <div className="mt-7">{children}</div>
          </m.div>
        </AnimatePresence>
      </div>
      {footer}
    </section>
  );
}

/**
 * Moves the focus once the requested step shows. A field under a closed "Advanced" appears a frame after the step
 * opens it, so the element is looked up for a few frames; the page scrolls only when it is out of view.
 */
function FocusOnRequest({ step, request }: { step: ConnectStepId; request: FocusRequest | null }) {
  React.useEffect(() => {
    if (!request || request.step !== step) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const el = document.getElementById(request.id);
      if (!el) {
        if (++tries < 10) frame = window.requestAnimationFrame(attempt);
        return;
      }
      el.focus({ preventScroll: true });
      const rect = el.getBoundingClientRect();
      const margin = 96;
      if (rect.top < margin || rect.bottom > window.innerHeight - margin) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollBy({ top: rect.top - window.innerHeight / 3, behavior: reduce ? "auto" : "smooth" });
      }
    };
    frame = window.requestAnimationFrame(attempt);
    return () => window.cancelAnimationFrame(frame);
  }, [step, request]);
  return null;
}
