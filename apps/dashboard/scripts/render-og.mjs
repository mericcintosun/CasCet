// Renders the 1200x630 link-preview images with the renderer Next.js ships (next/og): public/og.png (English)
// and public/og-tr.png (Turkish). lib/i18n/metadata.ts gives every page the image of its language.
//
//   pnpm --filter @cascet/dashboard exec node scripts/render-og.mjs [outDir]
//
// Inputs: public/media/sections/branches.webp (the brand's branches render) and public/brand/logo-mark.svg (the
// mark). The headlines repeat the home hero (lib/i18n/{en,tr}/home.ts, `heading`): keep them in step. Nothing that
// can go stale belongs on these images: no prices, dates, network status or URLs. The outputs are committed, so
// the site serves plain static files and the build never depends on this script.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
// next/og has no ESM entry for plain Node, so load its CommonJS file.
import og from "next/og.js";

const { ImageResponse } = og;
// sharp is installed with Next (its image optimizer): load it from Next's own dependencies, so this script adds
// none. It decodes the WebP background (next/og reads PNG and JPEG only) and packs the output into a palette PNG.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.argv[2] ?? join(root, "public");

const WIDTH = 1200;
const HEIGHT = 630;
const STAGE = "5, 6, 10";
const FG = "#f6f6f3";
const LIME = "#c6f94e";

/** One image per language. `lead` lines in white, then the `accent` lines in lime (the <em> of the hero heading). */
const IMAGES = [
  { file: "og.png", lead: ["Let your AI agent pay,"], accent: ["without losing control."] },
  { file: "og-tr.png", lead: ["Yapay zekâ ajanın", "ödeme yapsın,"], accent: ["kontrol sende kalsın."] },
];

/** createElement with the style first; satori wants display:flex on every element that has children. */
const h = (type, style, ...children) => createElement(type, { style: { display: "flex", ...style } }, ...children);
const layer = { position: "absolute", top: 0, left: 0, width: WIDTH, height: HEIGHT };
const dataUri = (type, buffer) => `data:${type};base64,${buffer.toString("base64")}`;
/** A linear gradient of the stage colour: `stops` are [percent, opacity] pairs. */
const scrim = (deg, stops) =>
  `linear-gradient(${deg}deg, ${stops.map(([at, alpha]) => `rgba(${STAGE}, ${alpha}) ${at}%`).join(", ")})`;

/** The branches fill the frame's height and keep their right edge; the empty left side of the render is cut. */
async function background() {
  const png = await sharp(join(root, "public/media/sections/branches.webp"))
    .resize(WIDTH, HEIGHT, { fit: "cover", position: "right" })
    .png()
    .toBuffer();
  return dataUri("image/png", png);
}

function shareImage({ lead, accent }, { backdrop, mark }) {
  return h(
    "div",
    { position: "relative", width: "100%", height: "100%", backgroundColor: `rgb(${STAGE})`, color: FG, fontFamily: "Geist" },
    createElement("img", { src: backdrop, width: WIDTH, height: HEIGHT, style: layer }),
    // Scrims: a calm, near-black stage under the type, darkest where the branch tips reach the headline; the
    // branches keep their glow on the right. Many stops, so the fade shows no edge.
    h("div", { ...layer, backgroundImage: scrim(90, [[0, 0.97], [38, 0.92], [54, 0.72], [66, 0.4], [78, 0.14], [90, 0]]) }),
    h("div", { ...layer, backgroundImage: scrim(0, [[0, 0.6], [12, 0.42], [24, 0.18], [36, 0]]) }),
    h(
      "div",
      { ...layer, flexDirection: "column", justifyContent: "space-between", padding: "60px 76px 70px" },
      h(
        "div",
        { alignItems: "center", fontSize: 40, fontWeight: 600, letterSpacing: "-0.025em" },
        // the mark's box has 12% air on each side: pull it left so its edge lines up with the headline
        createElement("img", { src: mark, width: 68, height: 68, style: { marginLeft: -8, marginRight: 8 } }),
        "CasCet",
      ),
      h(
        "div",
        { flexDirection: "column", fontSize: 68, fontWeight: 600, lineHeight: 1.04, letterSpacing: "-0.04em" },
        ...lead.map((line) => h("div", {}, line)),
        ...accent.map((line) => h("div", { color: LIME }, line)),
      ),
    ),
  );
}

const assets = {
  backdrop: await background(),
  mark: dataUri("image/svg+xml", await readFile(join(root, "public/brand/logo-mark.svg"))),
};
const font = (file) => readFile(join(root, "node_modules/geist/dist/fonts/geist-sans", file));
const fonts = [{ name: "Geist", data: await font("Geist-SemiBold.ttf"), weight: 600, style: "normal" }];

for (const image of IMAGES) {
  const response = new ImageResponse(shareImage(image, assets), { width: WIDTH, height: HEIGHT, fonts });
  const rendered = Buffer.from(await response.arrayBuffer());
  // A dithered 256-colour palette looks the same here at about a quarter of the bytes: previews load faster.
  const packed = await sharp(rendered).png({ palette: true, quality: 100, effort: 10, compressionLevel: 9 }).toBuffer();
  const out = join(outDir, image.file);
  await writeFile(out, packed);
  console.log(`wrote ${out} (${Math.round(packed.length / 1024)} KB)`);
}
