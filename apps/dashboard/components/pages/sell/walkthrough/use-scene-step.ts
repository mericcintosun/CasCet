"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import type { SceneCue } from "./scene-parts";

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** The step a cue starts a scene at. */
const startOf = (cue: SceneCue, last: number) => (cue === "done" ? last : cue === "idle" ? 0 : 1);

/**
 * The step a scene is at, from 0 (nothing has happened) to `last` (its end state). "done" holds `last`, "idle"
 * holds 0, and a number cue starts at 1; the scene calls `advance` as each hop arrives. Reduced motion always
 * holds `last` (the layout effect sets it before the first paint). Number cues only come from a visitor's action
 * on the client, so the server HTML is always the "done" or "idle" state.
 *
 *   const { step, advance, run } = useSceneStep(cue, 4);
 */
export function useSceneStep(cue: SceneCue, last: number) {
  const reduce = useReducedMotion();
  const [step, setStep] = React.useState(() => startOf(cue, last));

  useIsoLayoutEffect(() => {
    setStep(reduce ? last : startOf(cue, last));
  }, [cue, reduce, last]);

  const advance = React.useCallback(() => setStep((s) => Math.min(s + 1, last)), [last]);
  /** The cue as a number for keys (Beam runKey, arrival rings); 0 when the scene is not playing. */
  const run = typeof cue === "number" ? cue : 0;
  return { step, advance, run };
}
