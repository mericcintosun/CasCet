"use client";

import * as React from "react";
import { REDUCED_MOTION_QUERY } from "@/lib/home/hero-media";
import { beatStyle, clipTime, createSeeker, easeToward, trackProgress } from "@/lib/home/scroll-scrub";
import { matchesMedia, useMediaQuery } from "@/lib/shared/use-media-query";
import { HeroMedia } from "./hero-media";

/**
 * Where the stage pins: right under the site header, whose height :root gives as --site-header-h (65px,
 * app/globals.css). Pinning at the header's bottom, not at 0, means the stage never slides on the first scroll: at
 * scroll 0 it already sits where it stays.
 */
const STAGE_TOP = "var(--site-header-h, 65px)";

/**
 * The homepage's scroll-scrubbed intro: a section heightVh tall whose stage (the hero media plus the captions) is
 * pinned under the header while the visitor scrolls through it. The clip's playhead and the caption beats follow the
 * scroll, eased by a rAF loop that writes styles directly (no per-frame React render). The math is lib/home/scroll-scrub.ts.
 *
 * Everything that takes space is set by CSS in the server HTML (section height, stage size, the media box), so
 * nothing changes size after hydration. The loop runs only while the section is on screen and the playhead is still
 * easing, and it keeps one seek in flight at a time.
 *
 * With prefers-reduced-motion the section is static: the still and the captions stacked, no clip, no scroll track
 * (CSS handles the first paint; the effect never starts).
 */
export function ScrollVideo({ captions, heightVh = 300 }: { captions: React.ReactNode[]; heightVh?: number }) {
  const sectionRef = React.useRef<HTMLElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const capRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);

  React.useEffect(() => {
    // Read the query itself: the hook's state is still false on the first client frame.
    if (matchesMedia(REDUCED_MOTION_QUERY)) return;
    const section = sectionRef.current;
    const stage = stageRef.current;
    const video = videoRef.current;
    if (!section || !stage) return;
    const n = captions.length;
    const seeker = video ? createSeeker(video) : null;
    const shown: (boolean | undefined)[] = [];
    let stickyTop = 0;
    let target = 0;
    let current = 0;
    let raf = 0;
    let visible = false;

    const measure = () => {
      target = trackProgress({
        sectionTop: section.getBoundingClientRect().top,
        sectionHeight: section.offsetHeight,
        stageHeight: stage.offsetHeight,
        stickyTop,
      });
    };
    const measureLayout = () => {
      stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
      measure();
    };

    const apply = (p: number) => {
      if (video && seeker && video.readyState >= HTMLMediaElement.HAVE_METADATA) seeker.seek(clipTime(p, video.duration));
      for (let i = 0; i < n; i++) {
        const el = capRefs.current[i];
        if (!el) continue;
        const beat = beatStyle(p, i, n);
        el.style.opacity = String(beat.opacity);
        el.style.transform = `translateY(${beat.translateY}px)`;
        // A faded caption must not stay clickable or focusable (beat 1 holds the hero's links), but it stays in the
        // accessibility tree: a screen reader finds the page's h1 wherever the visitor has scrolled to.
        if (shown[i] !== beat.visible) {
          shown[i] = beat.visible;
          el.style.pointerEvents = beat.visible ? "" : "none";
          for (const link of el.querySelectorAll("a, button")) {
            if (beat.visible) link.removeAttribute("tabindex");
            else link.setAttribute("tabindex", "-1");
          }
        }
      }
    };

    const frame = () => {
      raf = 0;
      current = easeToward(current, target);
      apply(current);
      if (visible && current !== target) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (visible && !raf) raf = requestAnimationFrame(frame);
    };
    const onScroll = () => {
      if (!visible) return;
      measure();
      kick();
    };
    const onResize = () => {
      measureLayout();
      kick();
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) {
        measure();
        kick();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    io.observe(section);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    // A new source (first load, or the other rendition after a rotation): show the frame for the current scroll.
    const onMeta = () => apply(current);
    const onSeeked = () => seeker?.onSeeked();
    video?.addEventListener("loadedmetadata", onMeta);
    video?.addEventListener("seeked", onSeeked);

    measureLayout();
    current = target;
    apply(current);

    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      video?.removeEventListener("loadedmetadata", onMeta);
      video?.removeEventListener("seeked", onSeeked);
    };
  }, [captions.length, reducedMotion]);

  return (
    <section
      ref={sectionRef}
      className="relative h-[var(--sv-height)] motion-reduce:!h-auto"
      style={{ "--sv-height": `${heightVh}vh`, "--sv-top": STAGE_TOP } as React.CSSProperties}
    >
      <div
        ref={stageRef}
        className="sticky top-[var(--sv-top)] flex h-[calc(100vh_-_var(--sv-top))] items-center justify-center overflow-hidden bg-[hsl(228_16%_4%)] motion-reduce:static motion-reduce:h-auto motion-reduce:min-h-[70vh] motion-reduce:flex-col motion-reduce:gap-16 motion-reduce:py-24"
      >
        <HeroMedia videoRef={videoRef} />

        {/* legibility scrims: the stage is dark in both themes (dark clip, light captions), and its
            bottom edge fades into the page background. Measured through the whole track (desktop and phone), the
            caption column's 95th-percentile luminance stays at or under 0.14: white body text keeps 4.5:1. Muted
            small text needs a backing of its own (it needs 0.034). */}
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(228_16%_5%/0.68)] via-[hsl(228_16%_5%/0.55)] to-[hsl(228_16%_5%/0.8)]" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background" />
        <div className="grain absolute inset-0" />

        {/* pinned captions; full-width stage so lines don't collapse per-word. Static and stacked with reduced motion. */}
        {captions.map((c, i) => (
          <div
            key={i}
            ref={(el) => {
              capRefs.current[i] = el;
            }}
            className="absolute inset-0 flex items-center justify-center px-6 will-change-[opacity,transform] motion-reduce:!pointer-events-auto motion-reduce:relative motion-reduce:inset-auto motion-reduce:!transform-none motion-reduce:!opacity-100"
            // The first caption is the one visible at scroll position 0, so it is
            // rendered visible (no blank hero before JS runs, L100).
            style={{ opacity: i === 0 ? 1 : 0, pointerEvents: i === 0 ? undefined : "none" }}
          >
            {/* `dark` scopes the dark-theme tokens to the captions, so they stay light on the dark stage in light mode too */}
            <div className="dark w-full max-w-4xl text-center text-foreground">{c}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
