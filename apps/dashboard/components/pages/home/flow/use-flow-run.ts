"use client";

import * as React from "react";
import { useInView, usePageInView } from "motion/react";
import {
  AUTO_REST_MS,
  flowScript,
  frameAt,
  otherScenario,
  phaseCueIndex,
  phaseEndIndex,
  type FlowFrame,
  type FlowPhase,
  type FlowScenario,
  type FlowScript,
} from "@/lib/flow/timeline";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";

/** ready: rewound, waiting to be seen. playing: the clock runs through the cues. done: the end state shows. */
type Status = "ready" | "playing" | "done";

interface RunState {
  scenario: FlowScenario;
  /** Key of the current run: the beams of an earlier run unmount when it changes. */
  run: number;
  /** The last cue applied (-1: none yet). */
  cursor: number;
  /** Beams with a cue index up to here do not play: they belong before a seek point (or a still frame). */
  from: number;
  status: Status;
  /** Alternates paid and refused on its own until the visitor takes over. */
  auto: boolean;
  paused: boolean;
}

type Action =
  | { type: "arm" }
  | { type: "play" }
  | { type: "tick" }
  | { type: "start"; scenario: FlowScenario; from: number; auto: boolean }
  | { type: "still"; scenario: FlowScenario; cursor: number }
  | { type: "pause"; paused: boolean };

export interface FlowRun {
  scenario: FlowScenario;
  script: FlowScript;
  frame: FlowFrame;
  run: number;
  cursor: number;
  from: number;
  /** The clock is moving: a run is playing, on screen, in a visible tab and not paused. */
  running: boolean;
  /** A run is under way (it may be held off screen or paused). */
  playing: boolean;
  /** Something plays or will play on its own: the control offers Pause (else Play). */
  active: boolean;
  paused: boolean;
  /** The visitor prefers reduced motion: still frames only. */
  reduce: boolean;
  /** The visitor has taken over (picked a call, replayed, paused, jumped to a step): outcomes are announced. */
  touched: boolean;
  choose: (scenario: FlowScenario) => void;
  replay: () => void;
  seek: (phase: FlowPhase) => void;
  togglePause: () => void;
}

/**
 * The diagram's clock. The server renders the end state of a paid call (complete without JavaScript); once
 * mounted, a diagram still below the fold rewinds and plays when it scrolls into view, then alternates paid and
 * refused runs while it stays on screen, until the visitor picks one, replays, jumps to a step or pauses. Off
 * screen or in a hidden tab the clock waits where it is. With reduced motion nothing plays: the visitor's choices
 * switch between still frames.
 */
export function useFlowRun(target: React.RefObject<HTMLElement | null>, refusalLength: number): FlowRun {
  const reduce = useReducedMotionAfterMount();
  const inView = useInView(target, { amount: 0.35 });
  const pageVisible = usePageInView();

  const scripts = React.useMemo(
    () => ({ paid: flowScript("paid", refusalLength), refused: flowScript("refused", refusalLength) }),
    [refusalLength],
  );

  const reducer = React.useCallback(
    (state: RunState, action: Action): RunState => {
      const last = (scenario: FlowScenario) => scripts[scenario].cues.length - 1;
      switch (action.type) {
        case "arm":
          return { ...state, run: state.run + 1, cursor: -1, from: -1, status: "ready" };
        case "play":
          return state.status === "ready" ? { ...state, status: "playing" } : state;
        case "tick": {
          // Every cue of the same moment at once.
          const cues = scripts[state.scenario].cues;
          let cursor = state.cursor + 1;
          while (cursor + 1 < cues.length && cues[cursor + 1]!.at === cues[cursor]!.at) cursor++;
          return { ...state, cursor, status: cursor >= last(state.scenario) ? "done" : "playing" };
        }
        case "start":
          return { scenario: action.scenario, run: state.run + 1, cursor: action.from, from: action.from, status: "playing", auto: action.auto, paused: false };
        case "still":
          return { ...state, scenario: action.scenario, run: state.run + 1, cursor: action.cursor, from: action.cursor, status: "done", auto: false, paused: false };
        case "pause":
          return { ...state, paused: action.paused, auto: false };
      }
    },
    [scripts],
  );

  const [state, dispatch] = React.useReducer(reducer, undefined, () => ({
    scenario: "paid" as const,
    run: 0,
    cursor: scripts.paid.cues.length - 1,
    from: scripts.paid.cues.length - 1,
    status: "done" as const,
    auto: true,
    paused: false,
  }));

  const script = scripts[state.scenario];
  const frame = React.useMemo(() => frameAt(script, state.cursor), [script, state.cursor]);
  const running = state.status === "playing" && !state.paused && inView && pageVisible && !reduce;
  // The script time the clock stands at (ms): a ref, so pausing can keep the time already waited.
  const time = React.useRef(0);

  // Below the fold at mount: rewind, to play from the start once it is seen.
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = target.current;
    if (el && el.getBoundingClientRect().top > window.innerHeight) dispatch({ type: "arm" });
  }, [target]);

  React.useEffect(() => {
    if (state.status !== "ready" || !inView || reduce) return;
    time.current = 0;
    dispatch({ type: "play" });
  }, [state.status, inView, reduce]);

  // The clock: wait for the next cue, then apply it.
  React.useEffect(() => {
    if (!running) return;
    const next = script.cues[state.cursor + 1];
    if (!next) return;
    const started = performance.now();
    let fired = false;
    const timer = window.setTimeout(() => {
      fired = true;
      time.current = next.at;
      dispatch({ type: "tick" });
    }, Math.max(0, next.at - time.current));
    return () => {
      window.clearTimeout(timer);
      if (!fired) time.current = Math.min(next.at, time.current + performance.now() - started);
    };
  }, [running, script, state.cursor, state.run]);

  // Auto-play: rest on the outcome, then show the other call.
  React.useEffect(() => {
    if (state.status !== "done" || !state.auto || state.paused || !inView || !pageVisible || reduce) return;
    const timer = window.setTimeout(() => {
      time.current = 0;
      dispatch({ type: "start", scenario: otherScenario(state.scenario), from: -1, auto: true });
    }, AUTO_REST_MS);
    return () => window.clearTimeout(timer);
  }, [state.status, state.auto, state.paused, state.scenario, inView, pageVisible, reduce]);

  const choose = (scenario: FlowScenario) => {
    if (reduce) return dispatch({ type: "still", scenario, cursor: scripts[scenario].cues.length - 1 });
    time.current = 0;
    dispatch({ type: "start", scenario, from: -1, auto: false });
  };
  const replay = () => {
    time.current = 0;
    dispatch({ type: "start", scenario: state.scenario, from: -1, auto: false });
  };
  const seek = (phase: FlowPhase) => {
    if (reduce) return dispatch({ type: "still", scenario: state.scenario, cursor: phaseEndIndex(script, phase) });
    const index = phaseCueIndex(script, phase);
    time.current = script.cues[index]!.at;
    dispatch({ type: "start", scenario: state.scenario, from: index - 1, auto: false });
  };
  const active = !state.paused && (state.status === "playing" || state.auto);
  const togglePause = () => {
    if (active) return dispatch({ type: "pause", paused: true });
    // Play: carry on where it waits, or play the shown call again once it is over.
    if (state.status === "done") return replay();
    dispatch({ type: "pause", paused: false });
  };

  return {
    scenario: state.scenario,
    script,
    frame,
    run: state.run,
    cursor: state.cursor,
    from: state.from,
    running,
    playing: state.status === "playing",
    active,
    paused: state.paused,
    reduce,
    touched: !state.auto,
    choose,
    replay,
    seek,
    togglePause,
  };
}
