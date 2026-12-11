"use client";

import * as React from "react";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { flightSeconds, flightSteps } from "@/lib/playground/choreography";
import type { PlaygroundCall, PlaygroundControls } from "@/lib/playground/scenario";
import {
  EMPTY_SESSION,
  LIMIT_IDS,
  RESTING_GATES,
  initialControls,
  isInitial,
  latestEntry,
  sessionReducer,
  type GateMark,
  type LogEntry,
} from "@/lib/playground/session";

/** Extra time a flight may take before the session lands it anyway (a hidden tab pauses animation frames). */
const LANDING_GRACE_SECONDS = 1.5;

/**
 * The playground's state: the four limits (with a version that changes on every edit), the session of calls, and
 * what the instrument shows right now. Decisions and bookkeeping live in lib/playground/session.ts; this hook only
 * stores them and times the travelling call. With reduced motion a call lands the moment it is made.
 */
export function usePlayground() {
  const reduce = useReducedMotionAfterMount();
  const [{ controls, version }, setControlState] = React.useState(() => ({ controls: initialControls(), version: 0 }));
  const [session, dispatch] = React.useReducer(sessionReducer, EMPTY_SESSION);
  // How many checks of the travelling call have run so far.
  const [revealed, setRevealed] = React.useState<number>(LIMIT_IDS.length);

  /** Apply an edit; one that returns the same controls object is a no-op and keeps the version. */
  const editControls = React.useCallback((change: (current: PlaygroundControls) => PlaygroundControls) => {
    setControlState((state) => {
      const next = change(state.controls);
      return next === state.controls ? state : { controls: next, version: state.version + 1 };
    });
  }, []);

  const fire = React.useCallback(
    (call: PlaygroundCall) => {
      dispatch({ type: "fire", call, controls, version, instant: reduce });
      setRevealed(reduce ? LIMIT_IDS.length : 0);
    },
    [controls, version, reduce],
  );

  const land = React.useCallback((seq: number) => {
    dispatch({ type: "land", seq });
    setRevealed(LIMIT_IDS.length);
  }, []);

  const reveal = React.useCallback((index: number) => setRevealed((count) => Math.max(count, index + 1)), []);

  /** Start over: the starting limits, nothing spent, an empty log. */
  const startOver = React.useCallback(() => {
    editControls((current) => (isInitial(current) ? current : initialControls()));
    dispatch({ type: "newSession" });
    setRevealed(LIMIT_IDS.length);
  }, [editControls]);

  const flying: LogEntry | null = session.flight?.entry ?? null;
  const steps = React.useMemo(() => (flying ? flightSteps(flying.trace) : null), [flying]);

  // A flight always lands, even when its animation cannot finish.
  React.useEffect(() => {
    if (!flying || !steps) return;
    const timer = window.setTimeout(() => land(flying.seq), (flightSeconds(steps) + LANDING_GRACE_SECONDS) * 1000);
    return () => window.clearTimeout(timer);
  }, [flying, steps, land]);

  // The call the instrument shows: the travelling one, else the newest one if the limits have not changed since.
  const latest = latestEntry(session);
  const shown = flying ?? (latest && latest.version === version ? latest : null);
  const marks: readonly GateMark[] = shown ? shown.trace.map((mark, i) => (flying && i >= revealed ? "idle" : mark)) : RESTING_GATES;

  return {
    reduce,
    controls,
    editControls,
    startOver,
    /** There is something to start over from: a changed limit or a call. */
    touched: !isInitial(controls) || latest !== null,
    session,
    fire,
    land,
    reveal,
    /** The call on the track (travelling or resting), or null. */
    shown,
    /** The travelling call and its steps, or null. */
    flight: flying && steps ? { seq: flying.seq, steps } : null,
    /** The four checks as the track and the limit rows show them now, in LIMIT_IDS order. */
    marks,
  };
}
