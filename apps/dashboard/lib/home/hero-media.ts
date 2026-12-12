/**
 * The homepage hero's media (components/pages/home/hero-media.tsx): one scroll-scrubbed clip per screen shape, each
 * in H.264 (plays everywhere) and in AV1 (about a third smaller, used only where the device decodes it in hardware),
 * the poster cut from each clip's first frame, and the owner's stills for visitors who ask for reduced motion.
 *
 * The files live in public/media/hero. scripts/encode-hero-video.mjs makes the clips and posters and names each one
 * after the first 8 hex digits of its SHA-256, because next.config.mjs serves /media/* as immutable: a new encode
 * gets a new name (lib/home/hero-media.test.ts checks the names, the sizes and that every file exists).
 */

export interface HeroClip {
  /** H.264 High in MP4: every browser plays it. */
  mp4: string;
  /** AV1 in WebM, the same frames in about 35% fewer bytes. */
  av1: string;
  /** The AV1 file's codecs parameter (profile, level, tier, bit depth), for MediaCapabilities. */
  av1Codecs: string;
  /** The AV1 file's average bitrate in bits per second, for MediaCapabilities. */
  av1Bitrate: number;
  /** Frame 0 of the MP4 as WebP: the video fades in over the same pixels. */
  poster: string;
  width: number;
  height: number;
}

export interface HeroStill {
  src: string;
  width: number;
  height: number;
}

export type HeroRendition = "desktop" | "phone";
export type HeroCodec = "h264" | "av1";

/** Clip length and frame rate of both renditions. */
export const HERO_CLIP_SECONDS = 10;
export const HERO_FPS = 24;

/**
 * Screens at least 8:5 tall (phones held upright) get the 9:16 phone clip, everything wider the 16:9 one. The same
 * query picks the poster in <picture> and the clip in script, so the two always match.
 */
export const PHONE_QUERY = "(max-aspect-ratio: 5/8)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const HERO_CLIPS: Record<HeroRendition, HeroClip> = {
  desktop: {
    mp4: "/media/hero/hero-desktop.76898949.mp4",
    av1: "/media/hero/hero-desktop.ba88c0ae.webm",
    av1Codecs: "av01.0.05M.08",
    av1Bitrate: 916_000,
    poster: "/media/hero/poster-desktop.fe69929f.webp",
    width: 1280,
    height: 720,
  },
  phone: {
    mp4: "/media/hero/hero-phone.9a86a44c.mp4",
    av1: "/media/hero/hero-phone.18d9fb4c.webm",
    av1Codecs: "av01.0.04M.08",
    av1Bitrate: 393_000,
    poster: "/media/hero/poster-phone.4baa40bf.webp",
    width: 406,
    height: 720,
  },
};

/** The owner's hero stills ("Luminous Neon Mycelial Network", "Glowing Neon Neural Tree"): the reduced-motion hero. */
export const HERO_STILLS: Record<HeroRendition, HeroStill> = {
  desktop: { src: "/media/hero/still-desktop.webp", width: 1672, height: 941 },
  phone: { src: "/media/hero/still-mobile.webp", width: 941, height: 1672 },
};

export interface HeroPictureSource extends HeroStill {
  media: string;
}

export interface HeroPreload {
  href: string;
  media: string;
}

export const heroRendition = (phone: boolean): HeroRendition => (phone ? "phone" : "desktop");

/** What the hero shows for one answer to each query: the still with reduced motion, else the poster of the clip. */
export function heroImage({ reducedMotion, phone }: { reducedMotion: boolean; phone: boolean }): HeroStill {
  const rendition = heroRendition(phone);
  if (reducedMotion) return HERO_STILLS[rendition];
  const { poster, width, height } = HERO_CLIPS[rendition];
  return { src: poster, width, height };
}

/**
 * The hero <picture>: the first source whose media matches wins, and the <img> is the fallback. Reduced motion
 * shows the stills (no clip is ever loaded then); otherwise the poster of the clip this screen will get.
 */
export function heroPicture(): { sources: HeroPictureSource[]; fallback: HeroStill } {
  return {
    sources: [
      { media: `${REDUCED_MOTION_QUERY} and ${PHONE_QUERY}`, ...heroImage({ reducedMotion: true, phone: true }) },
      { media: REDUCED_MOTION_QUERY, ...heroImage({ reducedMotion: true, phone: false }) },
      { media: PHONE_QUERY, ...heroImage({ reducedMotion: false, phone: true }) },
    ],
    fallback: heroImage({ reducedMotion: false, phone: false }),
  };
}

const not = (query: string) => `(not ${query})`;

/**
 * A preload per picture, so the hero's first paint is fetched from the document head, as early as the fonts,
 * instead of when the parser reaches the <picture>. Each media query is true exactly when the <picture> picks that
 * picture, so a screen fetches one. (A browser that cannot read `not` in a media query skips those preloads; the
 * <picture> still loads its pick.)
 */
export function heroPreloads(): HeroPreload[] {
  return [true, false].flatMap((reducedMotion) =>
    [true, false].map((phone) => ({
      href: heroImage({ reducedMotion, phone }).src,
      media: `${reducedMotion ? REDUCED_MOTION_QUERY : not(REDUCED_MOTION_QUERY)} and ${phone ? PHONE_QUERY : not(PHONE_QUERY)}`,
    })),
  );
}

/** The MediaCapabilities question for a clip's AV1 file. */
export function av1Query(clip: HeroClip): MediaDecodingConfiguration {
  return {
    type: "file",
    video: { contentType: `video/webm; codecs="${clip.av1Codecs}"`, width: clip.width, height: clip.height, bitrate: clip.av1Bitrate, framerate: HERO_FPS },
  };
}

/**
 * AV1 only where it decodes smoothly and power-efficiently, which in practice means in hardware: every scroll step
 * is a seek, and seeking a software AV1 decoder on a phone costs battery and frames. H.264 everywhere else.
 */
export function heroCodec(av1: Pick<MediaCapabilitiesDecodingInfo, "supported" | "smooth" | "powerEfficient"> | null): HeroCodec {
  return av1?.supported && av1.smooth && av1.powerEfficient ? "av1" : "h264";
}

export const heroClipSrc = (rendition: HeroRendition, codec: HeroCodec): string =>
  codec === "av1" ? HERO_CLIPS[rendition].av1 : HERO_CLIPS[rendition].mp4;

/** What to try after a clip fails to load or decode: the H.264 file of the same rendition after AV1, else nothing. */
export function heroClipFallback(src: string): string | null {
  return Object.values(HERO_CLIPS).find((clip) => clip.av1 === src)?.mp4 ?? null;
}

/**
 * Whether to fetch a clip at all. Not with reduced motion (the still is the hero), not when the visitor asked the
 * browser to save data, and not on a 2G link (the poster already shows the first frame).
 */
export function shouldLoadHeroClip({ reducedMotion, saveData, effectiveType }: { reducedMotion: boolean; saveData?: boolean; effectiveType?: string }): boolean {
  return !reducedMotion && !saveData && effectiveType !== "2g" && effectiveType !== "slow-2g";
}
