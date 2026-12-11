// Renders the raster brand icons from public/logo.svg with the renderer Next.js ships (next/og), as
// scripts/render-og.mjs does for og.png.
//
//   pnpm --filter @cascet/dashboard exec node scripts/render-icons.mjs
//
// It writes two files:
// - public/logo.png, 1024x1024: the mark on an opaque #0b0d12 rounded tile, transparent outside the tile.
//   The MCP Registry entry (registry/server.json) points at https://cascet.vercel.app/logo.png with
//   sizes 1024x1024, and Glama and tools/discord reuse it. Keep the path and the size, so the registry
//   needs no republish.
// - app/apple-icon.png, 180x180: the mark on a full #0b0d12 square. iOS rounds the corners itself and
//   turns transparent pixels black, so this one stays square and opaque.
//
// app/icon.svg, the favicon, is written by hand: the same mark on the same dark tile, drawn larger for
// 16 px tabs, so it reads on light and dark browser tabs. Keep it in step with public/logo.svg.
//
// The outputs are committed, so the site serves plain static files and the build never depends on
// this script. The output is deterministic: run it again and git shows no change.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
// next/og has no ESM entry for plain Node, so load its CommonJS file.
import og from "next/og.js";

const { ImageResponse } = og;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const TILE = "#0b0d12";
const svg = await readFile(join(root, "public/logo.svg"), "utf8");
if (!svg.includes('viewBox="0 0 32 32"')) throw new Error("public/logo.svg: expected the 32x32 mark");
const markSrc = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

// mark: the side of the mark's 32x32 viewBox, about 62% of the icon, as in the header logo (20 of 32 px).
// radius: the tile's corner radius; 0 leaves a square for the platform to round.
const outputs = [
  { file: "public/logo.png", size: 1024, mark: 640, radius: 232 },
  { file: "app/apple-icon.png", size: 180, mark: 112, radius: 0 },
];

for (const { file, size, mark, radius } of outputs) {
  const tile = createElement(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        borderRadius: radius,
        backgroundColor: TILE,
      },
    },
    createElement("img", { src: markSrc, width: mark, height: mark }),
  );
  const response = new ImageResponse(tile, { width: size, height: size });
  const out = join(root, file);
  await writeFile(out, Buffer.from(await response.arrayBuffer()));
  console.log(`wrote ${out} (${size}x${size})`);
}
