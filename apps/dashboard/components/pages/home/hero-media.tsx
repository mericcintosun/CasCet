"use client";

import * as React from "react";
import { getImageProps } from "next/image";
import { preload } from "react-dom";
import {
  HERO_CLIPS,
  PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  av1Query,
  heroClipFallback,
  heroClipSrc,
  heroCodec,
  heroPicture,
  heroPreloads,
  heroRendition,
  shouldLoadHeroClip,
  type HeroCodec,
  type HeroRendition,
} from "@/lib/home/hero-media";
import { matchesMedia, useMediaQuery } from "@/lib/shared/use-media-query";
import { cn } from "@/lib/utils";

const PICTURE = heroPicture();
const PRELOADS = heroPreloads();
const { props: FALLBACK_IMG } = getImageProps({
  ...PICTURE.fallback,
  alt: "",
  unoptimized: true, // the encoder already wrote a small WebP; re-encoding it would drift from the video's pixels
  priority: true,
  fetchPriority: "high",
});

/** The visitor's connection hints (Chromium only). */
type Connection = { saveData?: boolean; effectiveType?: string };

/** AV1 where this device decodes it in hardware (see heroCodec), H.264 otherwise or when the question fails. */
async function pickCodec(rendition: HeroRendition): Promise<HeroCodec> {
  try {
    return heroCodec((await navigator.mediaCapabilities?.decodingInfo(av1Query(HERO_CLIPS[rendition]))) ?? null);
  } catch {
    return "h264";
  }
}

/** Runs cb once the main thread is idle (or soon, where requestIdleCallback is missing); returns a cancel. */
function whenIdle(cb: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(cb, { timeout: 2000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(cb, 300);
  return () => window.clearTimeout(id);
}

const INTENT_EVENTS = ["scroll", "pointerdown", "touchstart", "keydown"] as const;

/**
 * The hero's picture and clip, stacked in one box that fills the stage. Both are object-cover and centred in the
 * same box, so they share one framing.
 * - The <picture> is in the server HTML and is the first paint (the LCP): the poster of the clip this screen will
 *   get, which is that clip's frame 0 to the pixel, or the owner's still when the visitor asks for reduced motion.
 * - The <video> has no source in the HTML. Once the page has loaded and gone idle, or at the visitor's first scroll,
 *   tap or key, and while the hero is near the screen, it gets one file: the phone or the desktop clip, AV1 where
 *   hardware decodes it. It stays transparent until its first frame is on screen, then fades in over the identical
 *   poster, so nothing moves.
 * - With reduced motion, Save-Data or a 2G link no clip is fetched; the picture is the hero.
 * The scroll scrub (scroll-video.tsx) drives the clip's playhead through videoRef.
 */
export function HeroMedia({ videoRef, className }: { videoRef: React.RefObject<HTMLVideoElement | null>; className?: string }) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const phone = useMediaQuery(PHONE_QUERY);
  const [wanted, setWanted] = React.useState(false);
  const [src, setSrc] = React.useState<string | null>(null);
  const [shownSrc, setShownSrc] = React.useState<string | null>(null);

  // The picture is the first paint: request it from the document head, right after the fonts and ahead of the
  // scripts (React writes high-priority image preloads there and drops repeats). Measured at 1.6 Mbps: LCP 1.31 s on
  // desktop and 0.75 s on phones, against 1.39 s and 1.17 s for the old hero image.
  for (const { href, media } of PRELOADS) preload(href, { as: "image", media, fetchPriority: "high" });

  // 1. Want the clip after load and idle, or at the first sign of interaction, once the hero is near the screen.
  React.useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let near = false;
    let triggered = false;
    const update = () => {
      if (near && triggered) setWanted(true);
    };
    const trigger = () => {
      triggered = true;
      update();
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        near = Boolean(entry?.isIntersecting);
        update();
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(box);
    let cancelIdle = () => {};
    const onLoad = () => {
      cancelIdle = whenIdle(trigger);
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    for (const type of INTENT_EVENTS) window.addEventListener(type, trigger, { passive: true, once: true });
    return () => {
      io.disconnect();
      cancelIdle();
      window.removeEventListener("load", onLoad);
      for (const type of INTENT_EVENTS) window.removeEventListener(type, trigger);
    };
  }, []);

  // 2. Pick the file for this screen; again when the screen changes shape or reduced motion is switched.
  React.useEffect(() => {
    if (!wanted) return;
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    const { saveData, effectiveType } = connection ?? {}; // getters on the prototype: read them, do not spread
    if (!shouldLoadHeroClip({ reducedMotion: matchesMedia(REDUCED_MOTION_QUERY), saveData, effectiveType })) {
      setSrc(null);
      return;
    }
    let cancelled = false;
    const rendition = heroRendition(matchesMedia(PHONE_QUERY));
    void pickCodec(rendition).then((codec) => {
      if (!cancelled) setSrc(heroClipSrc(rendition, codec));
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, phone, reducedMotion]);

  // 3. Show the clip once its current frame is decoded and composited; after a failed AV1 file, try the H.264 one.
  React.useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    let timer = 0;
    const show = () => setShownSrc(src);
    const onFrame = () => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.seeking) return;
      if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(show);
      window.clearTimeout(timer);
      timer = window.setTimeout(show, 150); // a paused video may never present again; the poster is the same frame
    };
    const onError = () => setSrc(heroClipFallback(src));
    video.addEventListener("loadeddata", onFrame);
    video.addEventListener("seeked", onFrame);
    video.addEventListener("error", onError);
    onFrame();
    return () => {
      window.clearTimeout(timer);
      video.removeEventListener("loadeddata", onFrame);
      video.removeEventListener("seeked", onFrame);
      video.removeEventListener("error", onError);
    };
  }, [src, videoRef]);

  const ready = src !== null && shownSrc === src;
  return (
    <div
      ref={boxRef}
      aria-hidden
      className={cn(
        "absolute inset-0",
        // reduced motion: the stage is static and as tall as its stacked captions; the still fills the first screen and fades out
        "motion-reduce:bottom-auto motion-reduce:h-svh motion-reduce:[mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
        className,
      )}
    >
      <picture>
        {PICTURE.sources.map((source) => (
          <source key={source.media} media={source.media} srcSet={source.src} width={source.width} height={source.height} />
        ))}
        <img {...FALLBACK_IMG} alt="" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <video
        ref={videoRef}
        src={src ?? undefined}
        preload={src ? "auto" : "none"}
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        className={cn(
          "absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-700 ease-out motion-reduce:hidden",
          ready && "opacity-100",
        )}
      />
    </div>
  );
}
