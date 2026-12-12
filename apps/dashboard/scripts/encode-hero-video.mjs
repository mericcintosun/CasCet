// Encodes the homepage hero clips and cuts their posters from the encoded first frames.
//
//   node scripts/encode-hero-video.mjs --desktop <16:9 source.mp4> --phone <16:9 source.mp4> [--out public/media/hero]
//
// Needs ffmpeg (libx264, libsvtav1, lut3d) and cwebp on PATH (or FFMPEG / CWEBP). The outputs are committed, so the
// build never runs this script. Each file name carries the first 8 hex digits of its SHA-256: next.config.mjs serves
// /media/* as immutable, so a new encode must get a new name (lib/home/hero-media.test.ts checks the hashes).
//
// Per rendition:
// 1. Grade the source toward the brand with a 3D LUT made here: the sage haze becomes the near-black stage, luminance
//    drives a lime ramp (#C6F94E / #CDFA38 highlights), and pixels the source already tints cyan (dendrites, rings)
//    lean toward the brand teal #3DD6C6. The phone rendition is a centered 9:16 crop of its source (406x720, no
//    upscale). The audio track is dropped.
// 2. H.264 High@4.0, yuv420p, CRF 28, a keyframe every 12 frames and no B-frames: a scroll seek decodes at most 11
//    frames, measured to land within one display frame in Chromium. +faststart puts the index first.
// 3. AV1 in WebM (CRF 44, the same keyframe interval, low-delay prediction, index first): about a third smaller at
//    the same quality, served only where the browser reports power-efficient AV1 decoding (lib/home/hero-media.ts).
// 4. The poster is frame 0 of the H.264 file, decoded with the BT.709 matrix the browser uses, as WebP (quality 75:
//    39 dB from that frame, 19% smaller than quality 82; it is the hero's first paint): the video fades in over the
//    same picture.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const CWEBP = process.env.CWEBP ?? "cwebp";

const { values } = parseArgs({
  options: { desktop: { type: "string" }, phone: { type: "string" }, out: { type: "string", default: "public/media/hero" } },
});
if (!values.desktop || !values.phone) {
  console.error("usage: node scripts/encode-hero-video.mjs --desktop <source.mp4> --phone <source.mp4> [--out dir]");
  process.exit(2);
}

/** The grade: source luma at or below BLACK becomes the stage black; GAMMA > 1 keeps the mid-tones dark. */
const GRADE = { black: 0.08, gamma: 1.45, tealFrom: 0.05, tealTo: 0.22, tealAmount: 0.75 };
const LIME = [
  [0, [6, 10, 9]],
  [0.05, [8, 16, 10]],
  [0.15, [22, 48, 14]],
  [0.3, [58, 112, 18]],
  [0.45, [110, 175, 24]],
  [0.62, [170, 232, 40]],
  [0.78, [205, 250, 80]],
  [0.9, [228, 253, 150]],
  [1, [246, 255, 220]],
];
const TEAL = [
  [0, [6, 10, 9]],
  [0.05, [7, 17, 16]],
  [0.15, [10, 48, 44]],
  [0.3, [20, 105, 95]],
  [0.45, [38, 160, 148]],
  [0.62, [61, 214, 198]],
  [0.78, [120, 236, 222]],
  [0.9, [180, 248, 240]],
  [1, [232, 255, 252]],
];

const RENDITIONS = [
  { name: "desktop", source: values.desktop, crop: null },
  { name: "phone", source: values.phone, crop: "crop=406:720:437:0" },
];
const TAGS = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv"];

const clamp = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function ramp(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (t <= t1) return c0.map((v, k) => (v + (c1[k] - v) * ((t - t0) / (t1 - t0))) / 255);
  }
  return stops.at(-1)[1].map((v) => v / 255);
}

/** A 33-point .cube LUT of GRADE (red changes fastest). */
function cube() {
  const n = 33;
  const lines = ['TITLE "cascet-hero"', `LUT_3D_SIZE ${n}`];
  for (let b = 0; b < n; b++)
    for (let g = 0; g < n; g++)
      for (let r = 0; r < n; r++) {
        const [R, G, B] = [r / (n - 1), g / (n - 1), b / (n - 1)];
        const luma = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        const t = Math.pow(clamp((luma - GRADE.black) / (1 - GRADE.black)), GRADE.gamma);
        const w = smoothstep(GRADE.tealFrom, GRADE.tealTo, (B - R) / Math.max(G, 0.04)) * GRADE.tealAmount;
        const lime = ramp(LIME, t);
        const teal = ramp(TEAL, t);
        lines.push(lime.map((v, k) => clamp(v * (1 - w) + teal[k] * w).toFixed(5)).join(" "));
      }
  return lines.join("\n") + "\n";
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} exited with ${r.status}`);
}

/** Copies file into dir as <stem>.<sha256 prefix>.<ext> and returns the new path. */
function hashName(dir, stem, ext, file) {
  const bytes = readFileSync(file);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 8);
  const named = join(dir, `${stem}.${hash}.${ext}`);
  writeFileSync(named, bytes);
  return named;
}

const out = resolve(values.out);
const tmp = mkdtempSync(join(tmpdir(), "cascet-hero-"));
try {
  const lut = join(tmp, "grade.cube");
  writeFileSync(lut, cube());
  for (const { name, source, crop } of RENDITIONS) {
    // 1. graded lossless master (decoded with the BT.601 matrix the sources are tagged with)
    const master = join(tmp, `${name}.mkv`);
    const filters = [
      "scale=in_color_matrix=bt601:in_range=limited:out_range=full",
      "format=gbrp",
      `lut3d=file=${lut}:interp=tetrahedral`,
      ...(crop ? [crop] : []),
      "scale=out_color_matrix=bt709:out_range=limited",
      "format=yuv420p",
    ].join(",");
    run(FFMPEG, ["-v", "error", "-y", "-i", source, "-an", "-vf", filters, "-c:v", "ffv1", "-level", "3", master]);

    // 2. H.264
    const mp4 = join(tmp, `${name}.mp4`);
    run(FFMPEG, [
      ...["-v", "error", "-y", "-i", master, "-an", "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.0", "-preset", "veryslow"],
      ...["-crf", "28", "-g", "12", "-keyint_min", "12", "-sc_threshold", "0", "-bf", "0", "-pix_fmt", "yuv420p"],
      ...TAGS,
      ...["-movflags", "+faststart", "-map_metadata", "-1", "-fflags", "+bitexact", mp4],
    ]);

    // 3. AV1 in WebM
    const webm = join(tmp, `${name}.webm`);
    run(FFMPEG, [
      ...["-v", "error", "-y", "-i", master, "-an", "-c:v", "libsvtav1", "-preset", "4", "-crf", "44", "-g", "12"],
      ...["-pix_fmt", "yuv420p", "-svtav1-params", "pred-struct=1:scd=0:enable-overlays=0"],
      ...TAGS,
      ...["-map_metadata", "-1", "-fflags", "+bitexact", "-cues_to_front", "1", "-f", "webm", webm],
    ]);

    // 4. poster: frame 0 of the H.264 file
    const png = join(tmp, `${name}.png`);
    const webp = join(tmp, `${name}.webp`);
    run(FFMPEG, ["-v", "error", "-y", "-i", mp4, "-vf", "scale=in_color_matrix=bt709:in_range=limited:out_range=full,format=rgb24", "-frames:v", "1", png]);
    run(CWEBP, ["-quiet", "-q", "75", "-m", "6", "-sharp_yuv", "-metadata", "none", png, "-o", webp]);

    for (const [stem, ext, file] of [
      [`hero-${name}`, "mp4", mp4],
      [`hero-${name}`, "webm", webm],
      [`poster-${name}`, "webp", webp],
    ]) {
      const named = hashName(out, stem, ext, file);
      console.log(`${named.slice(out.length + 1)}  ${(statSync(named).size / 1024).toFixed(0)} KB`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
