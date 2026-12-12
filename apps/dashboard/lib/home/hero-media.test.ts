import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  HERO_CLIPS,
  HERO_CLIP_SECONDS,
  HERO_STILLS,
  PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  av1Query,
  heroClipFallback,
  heroClipSrc,
  heroCodec,
  heroImage,
  heroPicture,
  heroPreloads,
  heroRendition,
  shouldLoadHeroClip,
} from "./hero-media";

const root = new URL("../..", import.meta.url).pathname;
const publicFile = (src: string) => join(root, "public", src);
const bytes = (src: string) => readFileSync(publicFile(src));

/** Width and height of a WebP (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(buf: Buffer): [number, number] {
  assert.equal(buf.toString("latin1", 0, 4), "RIFF");
  assert.equal(buf.toString("latin1", 8, 12), "WEBP");
  const chunk = buf.toString("latin1", 12, 16);
  if (chunk === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  assert.equal(chunk, "VP8X");
  return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
}

/** The first top-level-to-leaf box on `path` in an MP4, as [start, end] of its payload. */
function mp4Box(buf: Buffer, path: string[], start = 0, end = buf.length): [number, number] | null {
  for (let at = start; at + 8 <= end; ) {
    const size = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    if (size < 8) return null;
    if (type === path[0]) return path.length === 1 ? [at + 8, at + size] : mp4Box(buf, path.slice(1), at + 8, at + size);
    at += size;
  }
  return null;
}

/** Track width and height of an MP4 (the 16.16 fixed-point pair that ends its tkhd box) and whether moov precedes mdat. */
function mp4Info(buf: Buffer): { size: [number, number]; faststart: boolean } {
  const tkhd = mp4Box(buf, ["moov", "trak", "tkhd"]);
  assert.ok(tkhd, "no moov/trak/tkhd box");
  const [, end] = tkhd;
  const moov = mp4Box(buf, ["moov"])![0];
  const mdat = mp4Box(buf, ["mdat"])![0];
  return { size: [buf.readUInt32BE(end - 8) >>> 16, buf.readUInt32BE(end - 4) >>> 16], faststart: moov < mdat };
}

/** Reads an EBML variable-length integer at `at`; `keepMarker` for element IDs. */
function vint(buf: Buffer, at: number, keepMarker: boolean): [number, number] {
  const first = buf[at]!;
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++;
  let value = keepMarker ? first : first & (0xff >> length);
  for (let i = 1; i < length; i++) value = value * 256 + buf[at + i]!;
  return [value, length];
}

/** Codec, pixel size and av1C record of the first video track of a WebM. */
function webmInfo(buf: Buffer): { codec: string; size: [number, number]; av1C: Buffer | null } {
  const MASTERS = new Set([0x18538067, 0x1654ae6b, 0xae, 0xe0]); // Segment, Tracks, TrackEntry, Video
  const out = { codec: "", size: [0, 0] as [number, number], av1C: null as Buffer | null };
  const walk = (start: number, end: number) => {
    for (let at = start; at < end; ) {
      const [id, idLength] = vint(buf, at, true);
      const [size, sizeLength] = vint(buf, at + idLength, false);
      const body = at + idLength + sizeLength;
      if (MASTERS.has(id)) walk(body, Math.min(end, body + size));
      else if (id === 0x86) out.codec ||= buf.toString("latin1", body, body + size);
      else if (id === 0xb0) out.size[0] ||= buf.readUIntBE(body, size);
      else if (id === 0xba) out.size[1] ||= buf.readUIntBE(body, size);
      else if (id === 0x63a2) out.av1C ??= buf.subarray(body, body + size);
      if (id === 0x1f43b675) return; // the first Cluster: the tracks are done
      at = body + size;
    }
  };
  assert.equal(buf.readUInt32BE(0), 0x1a45dfa3, "not EBML");
  walk(0, buf.length);
  return out;
}

const clips = Object.entries(HERO_CLIPS);

test("every hero clip and poster is in public/ and named after the first 8 hex digits of its SHA-256", () => {
  // /media/* is served immutable (next.config.mjs): a file whose bytes change must change its name.
  for (const [, clip] of clips) {
    for (const src of [clip.mp4, clip.av1, clip.poster]) {
      assert.ok(existsSync(publicFile(src)), `${src} is missing`);
      const hash = createHash("sha256").update(bytes(src)).digest("hex").slice(0, 8);
      assert.match(src, new RegExp(`^/media/hero/[a-z-]+\\.${hash}\\.(mp4|webm|webp)$`), `${src} should carry ${hash}`);
    }
  }
});

test("each poster, its H.264 clip and its AV1 clip have the same pixel size, the one lib/home/hero-media.ts states", () => {
  for (const [name, clip] of clips) {
    const size: [number, number] = [clip.width, clip.height];
    assert.deepEqual(webpSize(bytes(clip.poster)), size, `${name} poster`);
    const mp4 = mp4Info(bytes(clip.mp4));
    assert.deepEqual(mp4.size, size, `${name} mp4`);
    assert.ok(mp4.faststart, `${name} mp4 must have its moov box before mdat (+faststart)`);
    const webm = webmInfo(bytes(clip.av1));
    assert.equal(webm.codec, "V_AV1", `${name} webm codec`);
    assert.deepEqual(webm.size, size, `${name} webm`);
  }
  // the phone clip is a 9:16 crop and the desktop clip 16:9; neither is upscaled from the 1280x720 sources
  assert.ok(Math.abs(HERO_CLIPS.phone.width / HERO_CLIPS.phone.height - 9 / 16) < 0.01);
  assert.ok(Math.abs(HERO_CLIPS.desktop.width / HERO_CLIPS.desktop.height - 16 / 9) < 0.01);
  for (const [, clip] of clips) assert.ok(clip.height <= 720);
});

test("the AV1 codecs string and bitrate are the files' own, so MediaCapabilities is asked about the real stream", () => {
  for (const [name, clip] of clips) {
    const { av1C } = webmInfo(bytes(clip.av1));
    assert.ok(av1C && av1C.length >= 4, `${name} has no av1C record`);
    const profile = av1C[1]! >> 5;
    const level = av1C[1]! & 0x1f;
    const tier = av1C[2]! >> 7 ? "H" : "M";
    const bitDepth = (av1C[2]! >> 6) & 1 ? ((av1C[2]! >> 5) & 1 ? 12 : 10) : 8;
    assert.equal(clip.av1Codecs, `av01.${profile}.${String(level).padStart(2, "0")}${tier}.${String(bitDepth).padStart(2, "0")}`, name);
    const measured = (statSync(publicFile(clip.av1)).size * 8) / HERO_CLIP_SECONDS;
    assert.ok(Math.abs(measured - clip.av1Bitrate) / measured < 0.05, `${name} bitrate ${clip.av1Bitrate} vs ${measured}`);
  }
  assert.deepEqual(av1Query(HERO_CLIPS.phone), {
    type: "file",
    video: { contentType: 'video/webm; codecs="av01.0.04M.08"', width: 406, height: 720, bitrate: 393_000, framerate: 24 },
  });
});

test("the clips stay inside their byte budgets (about 2 MB for desktop, 0.8 MB for phones) and the posters under 40 KB", () => {
  const kb = (src: string) => statSync(publicFile(src)).size / 1024;
  assert.ok(kb(HERO_CLIPS.desktop.mp4) <= 2048);
  assert.ok(kb(HERO_CLIPS.phone.mp4) <= 820);
  for (const [, clip] of clips) assert.ok(kb(clip.av1) < kb(clip.mp4), "the AV1 file exists only because it is smaller");
  for (const [, clip] of clips) assert.ok(kb(clip.poster) <= 40, "the poster is the first paint (the LCP)");
});

test("the stills exist at their stated sizes", () => {
  for (const still of Object.values(HERO_STILLS)) assert.deepEqual(webpSize(bytes(still.src)), [still.width, still.height], still.src);
});

test("the picture shows the stills with reduced motion, else the poster of the clip the same screen gets", () => {
  const { sources, fallback } = heroPicture();
  assert.deepEqual(
    sources.map((s) => [s.media, s.src]),
    [
      [`${REDUCED_MOTION_QUERY} and ${PHONE_QUERY}`, HERO_STILLS.phone.src],
      [REDUCED_MOTION_QUERY, HERO_STILLS.desktop.src],
      [PHONE_QUERY, HERO_CLIPS.phone.poster],
    ],
  );
  assert.equal(fallback.src, HERO_CLIPS.desktop.poster);
  assert.equal(heroRendition(true), "phone");
  assert.equal(heroRendition(false), "desktop");
});

/** Whether a media query of `and`-joined hero queries, each possibly wrapped in (not ...), holds for one screen. */
function holds(media: string, screen: { reducedMotion: boolean; phone: boolean }): boolean {
  const atom = (query: string): boolean => {
    if (query === REDUCED_MOTION_QUERY) return screen.reducedMotion;
    if (query === PHONE_QUERY) return screen.phone;
    const negated = /^\(not (.+)\)$/.exec(query);
    assert.ok(negated, `unexpected media query part ${query}`);
    return !atom(negated[1]!);
  };
  return media.split(" and ").every(atom);
}

test("on every screen exactly one preload matches, and it fetches the picture the <picture> shows there", () => {
  const { sources, fallback } = heroPicture();
  const preloads = heroPreloads();
  for (const reducedMotion of [true, false]) {
    for (const phone of [true, false]) {
      const screen = { reducedMotion, phone };
      const shown = (sources.find((source) => holds(source.media, screen)) ?? fallback).src;
      assert.equal(shown, heroImage(screen).src);
      assert.deepEqual(
        preloads.filter((p) => holds(p.media, screen)).map((p) => p.href),
        [shown],
        JSON.stringify(screen),
      );
    }
  }
  assert.equal(heroImage({ reducedMotion: false, phone: true }).src, HERO_CLIPS.phone.poster);
  assert.equal(heroImage({ reducedMotion: true, phone: false }).src, HERO_STILLS.desktop.src);
});

test("AV1 only where it decodes smoothly and power-efficiently; H.264 otherwise; AV1 falls back to H.264", () => {
  assert.equal(heroCodec(null), "h264");
  assert.equal(heroCodec({ supported: true, smooth: true, powerEfficient: true }), "av1");
  assert.equal(heroCodec({ supported: true, smooth: true, powerEfficient: false }), "h264");
  assert.equal(heroCodec({ supported: true, smooth: false, powerEfficient: true }), "h264");
  assert.equal(heroCodec({ supported: false, smooth: false, powerEfficient: false }), "h264");
  assert.equal(heroClipSrc("desktop", "av1"), HERO_CLIPS.desktop.av1);
  assert.equal(heroClipSrc("phone", "h264"), HERO_CLIPS.phone.mp4);
  assert.equal(heroClipFallback(HERO_CLIPS.phone.av1), HERO_CLIPS.phone.mp4);
  assert.equal(heroClipFallback(HERO_CLIPS.desktop.av1), HERO_CLIPS.desktop.mp4);
  assert.equal(heroClipFallback(HERO_CLIPS.desktop.mp4), null);
});

test("no clip with reduced motion, Save-Data or a 2G link", () => {
  assert.equal(shouldLoadHeroClip({ reducedMotion: false }), true);
  assert.equal(shouldLoadHeroClip({ reducedMotion: false, saveData: false, effectiveType: "4g" }), true);
  assert.equal(shouldLoadHeroClip({ reducedMotion: false, effectiveType: "3g" }), true);
  assert.equal(shouldLoadHeroClip({ reducedMotion: true }), false);
  assert.equal(shouldLoadHeroClip({ reducedMotion: false, saveData: true }), false);
  assert.equal(shouldLoadHeroClip({ reducedMotion: false, effectiveType: "2g" }), false);
  assert.equal(shouldLoadHeroClip({ reducedMotion: false, effectiveType: "slow-2g" }), false);
});

test("nothing in app/ or components/ still points at the retired hero video and poster", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
    });
  const offenders = [...files(join(root, "app")), ...files(join(root, "components"))].filter((file) =>
    /["'(]\/(cinematic-cascet\.mp4|hero\.png)\b/.test(readFileSync(file, "utf8")),
  );
  assert.deepEqual(offenders, []);
});
