/**
 * The math of the homepage's scroll-scrubbed intro (components/pages/home/scroll-video.tsx), kept free of the DOM so
 * lib/home/scroll-scrub.test.ts can pin it: where the pinned stage is on its scroll track, which clip time and which
 * caption beat that shows, and one seek in flight at a time.
 */

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const smoothstep = (x: number): number => x * x * (3 - 2 * x);

/**
 * Progress (0 to 1) of a sticky stage through its section. The stage pins at `stickyTop` (right under the site
 * header), so progress starts with the first pixel of scroll and ends when the section's bottom meets the stage's.
 * Measured from the stage's own height, not window.innerHeight, so a phone's toolbar collapsing mid-scroll does not
 * move the playhead.
 */
export function trackProgress({ sectionTop, sectionHeight, stageHeight, stickyTop }: { sectionTop: number; sectionHeight: number; stageHeight: number; stickyTop: number }): number {
  const track = sectionHeight - stageHeight;
  return track > 0 ? clamp((stickyTop - sectionTop) / track, 0, 1) : 0;
}

/** Clip time at a progress. Stops a little short of the end: a seek to the very end can show a blank frame. */
export function clipTime(progress: number, duration: number, endGuard = 0.05): number {
  if (!Number.isFinite(duration) || duration <= endGuard) return 0;
  return clamp(progress, 0, 1) * (duration - endGuard);
}

/** One easing step of the playhead toward the scroll target (about 0.2 s of lag at 60 fps); snaps when close. */
export function easeToward(current: number, target: number, factor = 0.085, snap = 0.0005): number {
  const next = current + (target - current) * factor;
  return Math.abs(target - next) < snap ? target : next;
}

export interface BeatStyle {
  opacity: number;
  /** False once a beat is fully faded: it must not stay clickable or focusable. */
  visible: boolean;
  /** Vertical drift in px: a beat rises as the scroll passes it. */
  translateY: number;
}

/**
 * Beat i of n at progress p: the first beat is crisp at the top of the track and the last at the bottom; each fades
 * over a band of 0.62 / (n - 1) of the track around its centre and drifts 34 px per track.
 */
export function beatStyle(p: number, i: number, n: number): BeatStyle {
  const center = n > 1 ? i / (n - 1) : 0.5;
  const band = n > 1 ? 0.62 / (n - 1) : 1;
  const o = clamp(1 - Math.abs(p - center) / band, 0, 1);
  return { opacity: smoothstep(o), visible: o > 0.001, translateY: (p - center) * -34 };
}

/** The part of HTMLVideoElement a seeker touches. */
export interface Seekable {
  currentTime: number;
  readonly seeking: boolean;
}

/**
 * Coalesces scroll seeks: while one seek decodes, newer targets replace each other and only the latest runs when it
 * lands ('seeked'). Without this, every animation frame queues a seek and a slow decoder falls further behind.
 * Seeks closer than `minDelta` seconds to the current time are skipped.
 */
export function createSeeker(video: Seekable, minDelta = 0.015): { seek(time: number): void; onSeeked(): void } {
  let pending: number | null = null;
  const seek = (time: number) => {
    if (video.seeking) {
      pending = time;
      return;
    }
    pending = null;
    if (Math.abs(video.currentTime - time) > minDelta) video.currentTime = time;
  };
  return {
    seek,
    onSeeked() {
      if (pending === null) return;
      const time = pending;
      pending = null;
      seek(time);
    },
  };
}
